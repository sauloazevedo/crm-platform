import { AuthGuard } from "../../components/auth/auth-guard";
import { QuoteShell } from "../../components/quote-shell";

export default function QuotesPage() {
  return <AuthGuard><QuoteShell /></AuthGuard>;
}
