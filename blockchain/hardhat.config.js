import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { defineConfig } from "hardhat/config";

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  solidity: {
    version: "0.8.28",
  },
  networks: {
    // Node lokal yang dijalankan dengan: npx hardhat node
    localhost: {
      type: "http",
      url: "http://127.0.0.1:8545",
    },
  },
});
