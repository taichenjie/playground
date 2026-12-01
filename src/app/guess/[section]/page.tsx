import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuessGame } from "@/features/guess/components/guess-game";
import { GUESS_SLUGS, setupFor } from "@/features/guess/setups";

export function generateStaticParams() {
  return GUESS_SLUGS.map((section) => ({ section }));
}

export async function generateMetadata({ params }: PageProps<"/guess/[section]">): Promise<Metadata> {
  const setup = setupFor((await params).section);
  return setup ? { title: setup.name, description: setup.blurb } : {};
}

/** A Guess section: its Daily Ten, free play with filters, and challenge links, on the shared play screen. */
export default function GuessSectionPage({ params }: PageProps<"/guess/[section]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-6 h-[520px] w-full max-w-5xl animate-pulse rounded-[32px] bg-paper-deep" />}>
      <Section params={params} />
    </Suspense>
  );
}

async function Section({ params }: { params: PageProps<"/guess/[section]">["params"] }) {
  const setup = setupFor((await params).section);
  if (!setup) notFound();
  return <GuessGame slug={setup.slug} />;
}
