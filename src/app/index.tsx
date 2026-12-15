import { Redirect } from "expo-router";
import { View } from "react-native";
import { useSession } from "@/auth/use-session";
import { useWallet } from "@/wallet/use-wallet";
import { LoadingState } from "@/components/feedback";
import { useTheme } from "@/theme/tokens";

export default function IndexRoute() {
  const { colors } = useTheme();

  const { isAuthenticated, isGuest, isBootstrapping } = useSession();
  const walletApi = useWallet();
  if (isBootstrapping || (isAuthenticated && walletApi.isRestoring)) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: colors.paper,
        }}
      >
        <LoadingState label={isBootstrapping ? "Connecting to CampusNet…" : "Opening wallet…"} />
      </View>
    );
  }
  return <Redirect href={isAuthenticated || isGuest ? "/home" : "/login"} />;
}
