import { FlexWidget, TextWidget } from "react-native-android-widget";
import { WIDGET_DEEP_LINKS, type TransportWidgetData } from "@/widgets/types";
import { c, Card, Header, paletteOf, Pill, Row, rowsFor, type Size } from "./kit";

export function AndroidTransportWidget(props: TransportWidgetData, size?: Size) {
  const palette = paletteOf(props.theme);
  const rows = props.rows.slice(0, rowsFor(size, 2, 6, 27, 52));
  return (
    <Card palette={palette} uri={WIDGET_DEEP_LINKS.transport}>
      <Header palette={palette} title={`Leaving campus · ${props.mode}`} meta={props.updated} />
      {rows.length === 0 ? (
        <TextWidget text="No upcoming departures" style={{ color: c(palette.muted), fontSize: 13 }} />
      ) : (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          {rows.map((row, index) => (
            <Row key={`${row.line}-${index}`} last={index === rows.length - 1}>
              <Pill palette={palette} text={row.line} strong={row.kind === "train"} />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget
                  text={row.destination}
                  maxLines={1}
                  truncate="END"
                  style={{ color: c(palette.ink), fontSize: 13 }}
                />
              </FlexWidget>
              <TextWidget
                text={row.due}
                style={{ color: c(row.late ? palette.warning : palette.ink), fontSize: 13, fontWeight: "700" }}
              />
            </Row>
          ))}
        </FlexWidget>
      )}
    </Card>
  );
}
