# Ritual AI Bounty Judge

Starter for the Ritual workshop on June 23, 2026.

- `hardhat/` contains the Solidity contract, tests, and deployment scripts.
- `web/` contains the Next.js frontend for creating bounties, committing answers, revealing answers, judging, and finalizing.

## Required Track: Commit-Reveal Bounty

`AIJudge.sol` implements a two-phase submission lifecycle:

1. The bounty owner calls `createBounty(title, rubric, submissionDeadline, revealDeadline)` and funds the reward with `msg.value`.
2. Participants call `submitCommitment(bountyId, commitment)` before `submissionDeadline`.
3. After the submission deadline, participants call `revealAnswer(bountyId, answer, salt)` before `revealDeadline`.
4. The contract recomputes `keccak256(abi.encodePacked(answer, salt, msg.sender, bountyId))` and only stores revealed answers whose hash matches the earlier commitment.
5. Unrevealed commitments are never added to the revealed submissions array, so they are not eligible for judging.
6. After `revealDeadline`, the owner calls `judgeAll(bountyId, llmInput)` once with the full batch of revealed submissions.
7. After judging, the owner calls `finalizeWinner(bountyId, winnerIndex)` once; the chosen revealed submitter receives the full reward.

## Commitment Hash

Solidity formula:

```solidity
bytes32 commitment = keccak256(
    abi.encodePacked(answer, salt, msg.sender, bountyId)
);
```

Viem example:

```ts
import { encodePacked, keccak256, stringToHex } from "viem";

const salt = keccak256(stringToHex("my secret salt"));
const commitment = keccak256(
  encodePacked(
    ["string", "bytes32", "address", "uint256"],
    [answer, salt, walletAddress, bountyId],
  ),
);
```

Use the exact same `answer`, `salt`, wallet address, and `bountyId` during reveal. Changing any one of those values makes the reveal invalid.

## Test Plan

From `hardhat/`:

```bash
npm install
npm run build
npm test
```

The Solidity tests cover:

- valid commitment and reveal
- invalid salt reveal failure
- reveal before the submission deadline failure
- duplicate commitment failure
- non-owner judge/finalize failure
- winner finalization can happen only once

## Deployment

Set the deployer private key before deploying to Ritual:

```bash
cd hardhat
npm install
$env:DEPLOYER_PRIVATE_KEY="0x..."
npm run deploy:ritual
```

The deployment script prints the two Discord submission fields needed after a successful deploy:

```text
AIJudge deployed
Contract address: 0x...
Deploy transaction hash: 0x...
```

Fork URL for the submission form:

```text
https://github.com/aliorbz/ritual-chain-workshop.git
```

## Architecture Note

Commit-reveal protects submissions on a public chain by hiding the answer until after the commit phase closes. The tradeoff is that participants must come back for the reveal phase, and unrevealed commitments are intentionally discarded. This is simple, auditable, and chain-native, but it does not hide revealed answers from the public once judging begins. A Ritual-native TEE hidden-submission design could keep answers encrypted or private until the executor judges them, reducing the participant burden and preserving more privacy. The TEE approach is stronger for secrecy but depends more heavily on off-chain executor guarantees, attestation, and the exact Ritual precompile interface. This project uses commit-reveal because it satisfies the Required Track with clear on-chain enforcement while still batching all revealed answers into one Ritual LLM judging call.

## Reflection

The hardest part I struggled with was getting the timing model right without making the owner or submitters too powerful. A direct-submit bounty is easier to demo, but it leaks every answer before the deadline and lets later submitters copy or adapt from earlier ones. Commit-reveal fixes that by making the first transaction only a hash, but it introduces a second phase where honest users can forget to reveal. I chose to make unrevealed commitments ineligible because the judge cannot fairly score answers that were never opened on-chain. I also kept judging as a single batch call so the AI sees the full set of eligible submissions at once and the contract avoids a one-call-per-answer pattern. For local tests, the contract stores the provided judging bytes on the Hardhat chain so finalize behavior can be tested without the live Ritual precompile. On Ritual, the same `judgeAll` path calls the LLM precompile and stores the returned review bytes.
