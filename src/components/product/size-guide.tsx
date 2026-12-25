"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { canOptimize } from "@/lib/image-src";
import type { SizeTable } from "@/lib/product-story";
import { SizeTableView } from "./size-table";

/** Tautan "Panduan ukuran": membuka tabel dan gambar ukuran produk ini, atau halaman bantuan bila belum ada. */
export function SizeGuide({ table, image, imageRatio }: { table: SizeTable | null; image: string | null; imageRatio: number | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const linkCls = "mt-3 inline-block text-sm text-muted underline underline-offset-4 transition-colors hover:text-ink";
  if (!table && !image) return <Link href="/bantuan#ukuran" className={linkCls}>Panduan ukuran</Link>;

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={linkCls}>Panduan ukuran</button>
      <dialog
        ref={dialog}
        aria-label="Panduan ukuran"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="soft-dialog m-auto max-h-[88dvh] w-[calc(100vw-32px)] max-w-[680px] overflow-y-auto overscroll-contain rounded-2xl bg-ivory"
      >
        <div className="p-5 sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="font-serif text-3xl">Panduan ukuran</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Tutup panduan ukuran" className="-mr-2 grid size-11 place-items-center rounded-full transition-colors hover:bg-stone">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
          {table && <SizeTableView table={table} />}
          {image && (
            <Image src={image} alt="Gambar panduan ukuran" width={1200} height={Math.round(1200 / (imageRatio ?? 1))} sizes="(max-width: 680px) 100vw, 620px"
              unoptimized={!canOptimize(image)} className={`h-auto w-full rounded-xl ${table ? "mt-6" : ""}`} />
          )}
        </div>
      </dialog>
    </>
  );
}
