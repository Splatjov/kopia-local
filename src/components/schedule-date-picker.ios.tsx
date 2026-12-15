import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, environment } from "@expo/ui/swift-ui/modifiers";
import { useTheme } from "@/theme/tokens";

export function ScheduleDatePicker({ value, onChange }: { value: Date; onChange: (date: Date) => void }) {
  const { colors } = useTheme();

  return (
    <Host
      matchContents={{ vertical: true }}
      colorScheme="light"
      seedColor={colors.blue}
      style={{ alignSelf: "stretch" }}
    >
      <DatePicker
        title="Schedule date"
        selection={value}
        displayedComponents={["date"]}
        onDateChange={onChange}
        modifiers={[datePickerStyle("graphical"), environment("locale", "en_GB")]}
      />
    </Host>
  );
}
