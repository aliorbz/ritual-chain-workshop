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

At first, my instinct was to keep submissions public because that is the simplest way to build a bounty system. But while working through the workshop problem, it became obvious why that creates unfair incentives. If answers are visible immediately, later participants can read earlier submissions, combine ideas, and submit stronger versions without doing the original thinking.

The commit-reveal approach solves that in a simple way. During submission, participants only send a commitment hash instead of the real answer. That means everyone can prove they submitted something before the deadline without exposing their work. After submissions close, participants reveal their actual answer and the contract verifies that it matches the original commitment.

The tradeoff is that users now have to come back and reveal manually, and anyone who forgets loses eligibility. But the design stays transparent, easy to verify, and works entirely on-chain.

Compared to that, a Ritual-native approach could go further by keeping answers encrypted until judging happens inside a TEE-backed execution flow. That would reduce information leakage and make the experience smoother for users, but it also introduces more complexity and trust in the privacy infrastructure. For this assignment I stayed with commit-reveal because it keeps the system understandable while still allowing Ritual to judge submissions together in a single batch.

## Reflection

Building this changed how I think about fairness in AI systems a little haha. Before this, I mostly thought about the quality of judging, but not about what information people have access to before judging even starts.

I think the rules, reward amount, deadlines and final outcome should stay public because participants need to trust the process. But the submissions themselves should stay hidden during the active phase, otherwise people can copy ideas or adapt their answers after seeing others.

AI is useful for comparing submissions consistently and helping rank answers against a rubric, especially when there are many entries. But I do not think AI should automatically decide who gets paid. The final decision should still involve a human because context, judgment and responsibility matter.

What felt interesting about this is that fairness was not solved by making the AI smarter. It was solved by changing when information becomes visible.
