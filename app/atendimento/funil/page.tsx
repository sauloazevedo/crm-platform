import { AuthGuard } from "../../../components/auth/auth-guard";
import { WhatsAppPipeline } from "../../../components/whatsapp-pipeline";

export default function AtendimentoFunilPage() {
  return <AuthGuard><WhatsAppPipeline /></AuthGuard>;
}
