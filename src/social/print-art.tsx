import { Image } from "expo-image";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

// Stable crops of the campus and two Bremen prints, even after sorting the directory.
export const CampusPrint = memo(function CampusPrint({
  id,
  width,
  height,
  mine,
}: {
  id: string;
  width: number;
  height: number;
  mine: boolean;
}) {
  const variant = mine ? 0 : Array.from(id).reduce((value, c) => (value * 31 + c.charCodeAt(0)) % 3, 0);
  const half = Math.max((width * 2) / 3, height) + 3;
  return (
    <View
      style={{ width, height, overflow: "hidden", borderRadius: 9 }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {variant === 0 ? (
        <Image
          source={require("../../assets/images/campus-postcard.png")}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={{ top: "28%" }}
          cachePolicy="memory"
        />
      ) : (
        <Image
          source={require("../../assets/images/bremen-postcards.png")}
          contentFit="cover"
          cachePolicy="memory"
          style={{ width, height: half * 2, top: (height - half) * 0.34 - (variant - 1) * half }}
        />
      )}
    </View>
  );
});
