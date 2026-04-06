"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Trash2, FileText } from "lucide-react";
import type { LibraryItemData } from "@/types";

export default function LibraryPage() {
  const [items, setItems] = useState<LibraryItemData[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchItems = async () => {
    const res = await fetch("/api/library");
    const data = await res.json();
    setItems(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this document?")) return;
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b bg-white">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold">Document Library</h1>
          <Link
            href="/"
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Upload New PDF
          </Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-6 py-8">
        {loading ? (
          <p className="text-gray-500 text-center py-12">Loading...</p>
        ) : items.length === 0 ? (
          <div className="text-center py-16">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-4">No documents in library yet</p>
            <Link href="/" className="text-blue-600 hover:underline">
              Upload a PDF to get started
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-white border rounded-lg p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-medium text-sm">{item.segmentLabel}</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {item.pageCount} page{item.pageCount !== 1 ? "s" : ""} &middot;{" "}
                      {(item.fileSize / 1024).toFixed(0)} KB
                    </p>
                  </div>
                  <FileText className="w-5 h-5 text-gray-400 flex-shrink-0" />
                </div>

                <div className="text-xs text-gray-400 mb-3">
                  <p>From: {item.sourceFileName}</p>
                  <p>
                    Original pages:{" "}
                    {(item.sourcePages as number[]).join(", ")}
                  </p>
                </div>

                <div className="flex gap-2">
                  <a
                    href={`/api/library/${item.id}/download`}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    <Download className="w-3 h-3" />
                    Download
                  </a>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="px-3 py-1.5 text-xs border rounded text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
