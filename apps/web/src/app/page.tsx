import Image from "next/image";

export default function Home() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <Image src="/brand/logo.png" alt="ClariFlow. Know More. Sort Less." width={360} height={140} priority className="h-auto w-full max-w-sm" />
    </main>
  );
}
