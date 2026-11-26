import { CabinForm } from "@/components/admin/cabin-form";
import { requireAdmin } from "@/lib/auth";
import { saveCabinAction } from "../../../actions";

export default async function NewCabinPage() {
  await requireAdmin();
  return (
    <div>
      <h1 className="font-display mb-6 text-3xl font-semibold text-pine">Nueva cabaña</h1>
      <CabinForm cabin={null} action={saveCabinAction.bind(null, null)} />
    </div>
  );
}
