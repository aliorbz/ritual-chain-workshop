// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIJudge} from "../contracts/AIJudge.sol";

contract AIJudgeTest is Test {
    AIJudge private judge;

    address private owner = address(0xA11CE);
    address private alice = address(0xB0B);
    address private mallory = address(0xBAD);

    uint256 private constant REWARD = 1 ether;
    uint256 private bountyId;
    uint256 private submissionDeadline;
    uint256 private revealDeadline;

    function setUp() public {
        judge = new AIJudge();
        vm.deal(owner, 10 ether);
        vm.deal(alice, 1 ether);
        vm.deal(mallory, 1 ether);

        submissionDeadline = block.timestamp + 1 days;
        revealDeadline = submissionDeadline + 1 days;

        vm.prank(owner);
        bountyId = judge.createBounty{value: REWARD}(
            "Privacy bounty",
            "Pick the best private answer",
            submissionDeadline,
            revealDeadline
        );
    }

    function test_ValidCommitmentAndReveal() public {
        bytes32 salt = bytes32("salt");
        string memory answer = "Use commit-reveal.";
        bytes32 commitment = commitmentFor(answer, salt, alice, bountyId);

        vm.prank(alice);
        judge.submitCommitment(bountyId, commitment);

        vm.warp(submissionDeadline);

        vm.prank(alice);
        judge.revealAnswer(bountyId, answer, salt);

        (address submitter, string memory revealedAnswer) = judge.getSubmission(
            bountyId,
            0
        );
        assertEq(submitter, alice);
        assertEq(revealedAnswer, answer);
    }

    function test_InvalidSaltRevealFails() public {
        bytes32 salt = bytes32("salt");
        bytes32 wrongSalt = bytes32("wrong");
        string memory answer = "Use commit-reveal.";

        vm.prank(alice);
        judge.submitCommitment(
            bountyId,
            commitmentFor(answer, salt, alice, bountyId)
        );

        vm.warp(submissionDeadline);

        vm.prank(alice);
        vm.expectRevert(bytes("invalid reveal"));
        judge.revealAnswer(bountyId, answer, wrongSalt);
    }

    function test_RevealBeforeSubmissionDeadlineFails() public {
        bytes32 salt = bytes32("salt");
        string memory answer = "Use commit-reveal.";

        vm.prank(alice);
        judge.submitCommitment(
            bountyId,
            commitmentFor(answer, salt, alice, bountyId)
        );

        vm.prank(alice);
        vm.expectRevert(bytes("reveal not open"));
        judge.revealAnswer(bountyId, answer, salt);
    }

    function test_RevealAfterRevealDeadlineFails() public {
        bytes32 salt = bytes32("salt");
        string memory answer = "Use commit-reveal.";

        vm.prank(alice);
        judge.submitCommitment(
            bountyId,
            commitmentFor(answer, salt, alice, bountyId)
        );

        vm.warp(revealDeadline + 1);

        vm.prank(alice);
        vm.expectRevert(bytes("reveal closed"));
        judge.revealAnswer(bountyId, answer, salt);
    }

    function test_DuplicateCommitmentFails() public {
        bytes32 commitment = commitmentFor(
            "Use commit-reveal.",
            bytes32("salt"),
            alice,
            bountyId
        );

        vm.startPrank(alice);
        judge.submitCommitment(bountyId, commitment);
        vm.expectRevert(bytes("already committed"));
        judge.submitCommitment(bountyId, commitment);
        vm.stopPrank();
    }

    function test_NonOwnerCannotJudgeOrFinalize() public {
        commitRevealAlice();
        vm.warp(revealDeadline);

        vm.prank(mallory);
        vm.expectRevert(bytes("not bounty owner"));
        judge.judgeAll(bountyId, bytes("review"));

        vm.prank(owner);
        judge.judgeAll(bountyId, bytes("review"));

        vm.prank(mallory);
        vm.expectRevert(bytes("not bounty owner"));
        judge.finalizeWinner(bountyId, 0);
    }

    function test_WinnerCanOnlyBeFinalizedOnce() public {
        commitRevealAlice();
        vm.warp(revealDeadline);

        vm.prank(owner);
        judge.judgeAll(bountyId, bytes("review"));

        vm.prank(owner);
        judge.finalizeWinner(bountyId, 0);

        vm.prank(owner);
        vm.expectRevert(bytes("already finalized"));
        judge.finalizeWinner(bountyId, 0);
    }

    function commitRevealAlice() private {
        bytes32 salt = bytes32("salt");
        string memory answer = "Use commit-reveal.";

        vm.prank(alice);
        judge.submitCommitment(
            bountyId,
            commitmentFor(answer, salt, alice, bountyId)
        );

        vm.warp(submissionDeadline);

        vm.prank(alice);
        judge.revealAnswer(bountyId, answer, salt);
    }

    function commitmentFor(
        string memory answer,
        bytes32 salt,
        address submitter,
        uint256 id
    ) private pure returns (bytes32) {
        return keccak256(abi.encodePacked(answer, salt, submitter, id));
    }
}
