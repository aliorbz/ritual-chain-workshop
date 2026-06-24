"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { encodePacked, keccak256, stringToHex } from "viem";
import { useNow } from "@/hooks/useNow";
import aiJudgeAbi from "@/abi/AIJudge";
import { contractAddress } from "@/config/contract";
import { ritualChain } from "@/config/wagmi";
import { canCommit, canReveal, type Bounty } from "@/lib/bounty";
import { useWriteTx } from "@/hooks/useWriteTx";
import {
  Card,
  CardHeader,
  CardBody,
  Field,
  Textarea,
  Button,
  TxStatus,
  Input,
} from "@/components/ui";

const explorerBase = ritualChain.blockExplorers?.default.url;

export function SubmitAnswer({
  bountyId,
  bounty,
  onSubmitted,
}: {
  bountyId: bigint;
  bounty: Bounty;
  onSubmitted: () => void;
}) {
  const { address, isConnected } = useAccount();
  const [answer, setAnswer] = useState("");
  const [saltText, setSaltText] = useState("");
  const now = useNow();

  const commitTx = useWriteTx(() => onSubmitted());
  const revealTx = useWriteTx(() => {
    setAnswer("");
    setSaltText("");
    onSubmitted();
  });

  const nowSeconds = now / 1000;
  const commitOpen = canCommit(bounty, nowSeconds);
  const revealOpen = canReveal(bounty, nowSeconds);

  if (!commitOpen && !revealOpen) return null;

  const salt = saltText.trim() ? keccak256(stringToHex(saltText.trim())) : null;
  const commitment =
    answer.trim() && salt && address
      ? keccak256(
          encodePacked(
            ["string", "bytes32", "address", "uint256"],
            [answer.trim(), salt, address, bountyId],
          ),
        )
      : null;

  async function handleCommit(e: React.FormEvent) {
    e.preventDefault();
    if (!commitment || !contractAddress) return;
    try {
      await commitTx.run({
        address: contractAddress,
        abi: aiJudgeAbi,
        functionName: "submitCommitment",
        args: [bountyId, commitment],
        chainId: ritualChain.id,
      });
    } catch {
      /* surfaced via commitTx.state */
    }
  }

  async function handleReveal(e: React.FormEvent) {
    e.preventDefault();
    if (!answer.trim() || !salt || !contractAddress) return;
    try {
      await revealTx.run({
        address: contractAddress,
        abi: aiJudgeAbi,
        functionName: "revealAnswer",
        args: [bountyId, answer.trim(), salt],
        chainId: ritualChain.id,
      });
    } catch {
      /* surfaced via revealTx.state */
    }
  }

  return (
    <Card>
      <CardHeader
        title={commitOpen ? "Commit an answer" : "Reveal your answer"}
        subtitle={
          commitOpen
            ? "Send only the answer hash before the submission deadline."
            : "Reveal the exact answer and salt from your commitment."
        }
      />
      <CardBody>
        <form onSubmit={commitOpen ? handleCommit : handleReveal} className="space-y-3">
          <Field label="Your answer">
            <Textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              rows={5}
              placeholder="Write your submission..."
            />
          </Field>
          <Field label="Salt">
            <Input
              value={saltText}
              onChange={(e) => setSaltText(e.target.value)}
              placeholder="Keep this secret until reveal"
            />
          </Field>
          {commitOpen && commitment ? (
            <p className="break-all font-mono text-xs text-zinc-500">
              Commitment: {commitment}
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={
              !isConnected ||
              !answer.trim() ||
              !saltText.trim() ||
              commitTx.isBusy ||
              revealTx.isBusy
            }
            className="w-full"
          >
            {commitTx.isBusy || revealTx.isBusy
              ? commitOpen
                ? "Committing..."
                : "Revealing..."
              : commitOpen
                ? "Submit commitment"
                : "Reveal answer"}
          </Button>
          {!isConnected && (
            <p className="text-xs text-zinc-500">Connect your wallet to submit.</p>
          )}
          <TxStatus
            state={commitOpen ? commitTx.state : revealTx.state}
            error={commitOpen ? commitTx.error : revealTx.error}
            hash={commitOpen ? commitTx.hash : revealTx.hash}
            explorerBase={explorerBase}
          />
        </form>
      </CardBody>
    </Card>
  );
}
