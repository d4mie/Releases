import Link from "next/link";

export default function MissingCase() {
  return (
    <div className="card p-6">
      <h1 className="font-serif text-3xl">That file is not on the desk</h1>
      <Link className="mt-4 inline-block text-forest" href="/cases">
        Back to cases
      </Link>
    </div>
  );
}
