import { Suspense } from "react";
import { Loading } from "@/components/ui";
import JoinView from "./join-view";

export default function Page({ params }: PageProps<"/g/[code]">) {
  return (
    <Suspense fallback={<Loading />}>
      <JoinView params={params} />
    </Suspense>
  );
}
