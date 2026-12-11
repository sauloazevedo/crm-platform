import { AuthGuard } from "../../components/auth/auth-guard";
import { WalletShell } from "../../components/wallet-shell";

export default function WalletPage() {
  return (
    <AuthGuard>
      <WalletShell />
    </AuthGuard>
  );
}
