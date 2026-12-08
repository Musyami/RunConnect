"use client";

// components/Pagination.tsx
// Komponen navigasi halaman bernomor (< 1 2 3 4 5 ... >) dan hook jumlah kartu per halaman
// Sesuai PRD3 ("Revisi Tambahan 5 Des, sore") & prototype/Run_Connect.html baris 304-306.

import React, { useEffect, useState } from "react";

// Menentukan jumlah kartu per halaman: 6 di HP (< 640px), 12 di tablet/laptop (>= 640px)
export function useCardsPerPage(): number {
  const [perPage, setPerPage] = useState(12);

  useEffect(() => {
    const update = () => {
      setPerPage(window.innerWidth < 640 ? 6 : 12);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return perPage;
}

interface PaginationProps {
  totalItems: number;
  currentPage: number;
  perPage: number;
  onPageChange: (nextPage: number) => void;
  scrollTargetId?: string;
}

export default function Pagination({
  totalItems,
  currentPage,
  perPage,
  onPageChange,
  scrollTargetId = "lst",
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  if (totalPages < 2) return null;

  const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);
  const startPage =
    totalPages <= 5
      ? 1
      : Math.max(1, Math.min(safeCurrent - 2, totalPages - 4));
  const endPage =
    totalPages <= 5 ? totalPages : Math.min(totalPages, startPage + 4);

  const pageNumbers: number[] = [];
  for (let i = startPage; i <= endPage; i += 1) {
    pageNumbers.push(i);
  }

  const handleSelect = (page: number) => {
    if (page < 1 || page > totalPages || page === safeCurrent) return;
    onPageChange(page);
    if (typeof document !== "undefined" && scrollTargetId) {
      const target = document.getElementById(scrollTargetId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  const prevDisabled = safeCurrent < 2;
  const nextDisabled = safeCurrent >= totalPages;

  return (
    <div className="pgw">
      <div className="pgn" role="navigation" aria-label="Halaman">
        <button
          type="button"
          className={`pgb pgarrow ${prevDisabled ? "on" : ""}`}
          disabled={prevDisabled}
          aria-disabled={prevDisabled ? "true" : undefined}
          aria-label="Halaman sebelumnya"
          onClick={() => handleSelect(safeCurrent - 1)}
        >
          &lt;
        </button>

        {startPage > 1 && <span className="pgb">…</span>}

        {pageNumbers.map((num) => {
          const isCurrent = num === safeCurrent;
          return (
            <button
              key={num}
              type="button"
              className={`pgb ${isCurrent ? "on" : ""}`}
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => handleSelect(num)}
            >
              {num}
            </button>
          );
        })}

        {endPage < totalPages && <span className="pgb">…</span>}

        <button
          type="button"
          className={`pgb pgarrow ${nextDisabled ? "on" : ""}`}
          disabled={nextDisabled}
          aria-disabled={nextDisabled ? "true" : undefined}
          aria-label="Halaman berikutnya"
          onClick={() => handleSelect(safeCurrent + 1)}
        >
          &gt;
        </button>
      </div>
    </div>
  );
}
