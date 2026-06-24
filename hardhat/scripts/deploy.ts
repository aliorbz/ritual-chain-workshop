import { artifacts, network } from "hardhat";

const connection = await network.create();
const { viem } = connection;

const publicClient = await viem.getPublicClient();
const [walletClient] = await viem.getWalletClients();
const artifact = await artifacts.readArtifact("AIJudge");

const deployTxHash = await walletClient.deployContract({
  abi: artifact.abi,
  bytecode: artifact.bytecode as `0x${string}`,
  account: walletClient.account,
  chain: walletClient.chain,
});
const receipt = await publicClient.waitForTransactionReceipt({
  hash: deployTxHash,
});

console.log("AIJudge deployed");
console.log(`Contract address: ${receipt.contractAddress}`);
console.log(`Deploy transaction hash: ${deployTxHash}`);
