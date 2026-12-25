import type { SizeTable } from "@/lib/product-story";

export function SizeTableView({ table }: { table: SizeTable }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[15px]">
        <thead>
          <tr className="border-b border-line">
            {table.columns.map((c, i) => <th key={i} scope="col" className="py-2 pr-4 font-medium text-ink">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {row.map((cell, j) => <td key={j} className={`py-2.5 pr-4 tabular-nums ${j === 0 ? "text-ink" : "text-muted"}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
