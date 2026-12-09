import { Suspense } from "react";
import { Loading } from "@/components/ui";
import ParticipantView from "./participant-view";

export default function Page({ params }: PageProps<"/p/[token]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ParticipantView params={params} />
    </Suspense>
  );
}
