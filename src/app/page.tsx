import { Dropzone } from "@/components/upload/dropzone";
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b bg-white">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold">PDF Parser</h1>
          <Link
            href="/library"
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            View Library
          </Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold mb-3">
            Parse & Segment Multi-Document PDFs
          </h2>
          <p className="text-gray-600">
            Upload a PDF containing multiple documents. We'll use AI to detect
            document boundaries, then let you review and adjust before saving
            each document individually.
          </p>
        </div>
        <Dropzone />
      </main>
    </div>
  );
}
