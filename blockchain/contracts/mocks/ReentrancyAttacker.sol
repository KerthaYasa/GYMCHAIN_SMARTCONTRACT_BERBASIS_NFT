// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {GymMembership} from "../GymMembership.sol";

/**
 * KHUSUS PENGUJIAN. Kontrak ini TIDAK PERNAH di-deploy ke aplikasi.
 * Ia berperan sebagai "penjual jahat": saat menerima ETH hasil penjualan,
 * ia mencoba memanggil kontrak GymMembership lagi (serangan reentrancy).
 * Test memastikan serangan itu GAGAL.
 */
contract ReentrancyAttacker {
    GymMembership public immutable target;
    uint256 public tokenId;

    bool public reenterBuyBlocked; // true jika buyMembership kedua ditolak guard
    bool public reenterBuySucceeded; // true jika serangan berhasil (seharusnya tidak pernah)
    bool public reenterCancelBlocked;

    /// Jika true, kontrak ini menolak menerima ETH (mensimulasikan penerima yang gagal)
    bool public rejectPayments;

    constructor(GymMembership _target) {
        target = _target;
    }

    function buyAndList(uint256 listingPrice) external payable {
        target.buyMembership{value: msg.value}();
        tokenId = target.currentTokenOf(address(this));
        target.createListing(tokenId, listingPrice);
    }

    function setRejectPayments(bool value) external {
        rejectPayments = value;
    }

    receive() external payable {
        require(!rejectPayments, "Penerima menolak ETH");
        // Serangan 1: beli membership baru saat transaksi penjualan masih berjalan
        uint256 price = target.membershipPrice();
        if (address(this).balance >= price) {
            try target.buyMembership{value: price}() {
                reenterBuySucceeded = true;
            } catch {
                reenterBuyBlocked = true;
            }
        }
        // Serangan 2: batalkan listing yang sedang dibeli
        try target.cancelListing(tokenId) {
            // tidak boleh berhasil
        } catch {
            reenterCancelBlocked = true;
        }
    }
}
