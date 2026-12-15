import Svg, { Path } from "react-native-svg";
import { useTheme } from "@/theme/tokens";

const lines = {
  star: "M12 2.5 15 9l7 .8-5.3 4.9 1.6 7L12 18l-6.4 3.5L7 14.6 2 9.8 9 9Z",
  pencil: "M4 20l1-5L16.5 3.5q1.5-1.5 3 0l1 1q1.5 1.5 0 3L9 19z M14.5 5.5l4 4 M4 20l4-1.1",
  search: "M16 16l5.5 5 M17.5 9.7c.5 10.9-15.2 10.6-15 .5C2.5.2 17 .1 17.5 9.7Z",
  more: "M4 12h.2M12 12h.2M20 12h.2",
  close: "M5 5l14 14 M19 5 5 19",
  campus: "M2 9 12 3l10 6-20 .2 M5 12v6m4.7-6v6m4.6-6v6m4.7-6v6 M2 21l20-.1",
  year: "M2 9 12 4l10 5-10 5L2 9 M6 12v4q6 5 12 0v-4 M22 9v7",
  list: "M3 5h.5 M3 12h.5 M3 19h.5 M8 5h13 M8 12h12 M8 19h13",
  deck: "m4 8 12-3 3 14-12 3z M9 3l11-1 2 13",
};
export function Mark({
  name,
  size = 22,
  color,
  filled = false,
}: {
  name: keyof typeof lines;
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={lines[name]}
        fill={filled ? "#FFCF49" : "none"}
        stroke={filled ? "#A56106" : (color ?? colors.ink)}
        strokeWidth={name === "more" ? 3.6 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
