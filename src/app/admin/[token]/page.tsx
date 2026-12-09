import { Suspense } from "react";
import { Loading } from "@/components/ui";
import AdminView from "./admin-view";

export default function Page({ params }: PageProps<"/admin/[token]">) {
  return (
    <Suspense fallback={<Loading />}>
      <AdminView params={params} />
    </Suspense>
  );
}
