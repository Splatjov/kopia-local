import { FlexWidget, TextWidget } from "react-native-android-widget";
import { WIDGET_DEEP_LINKS, type BalanceWidgetData } from "@/widgets/types";
import { Button, c, Card, Grow, Header, paletteOf, Row, rowsFor, type Size } from "./kit";

export function AndroidBalanceWidget(props: BalanceWidgetData, size?: Size) {
  const palette = paletteOf(props.theme);
  if (!props.connected)
    return (
      <Card palette={palette} uri="kopia-local://home">
        <Header palette={palette} title="Payments off" />
        <TextWidget text="Connect a server in Settings" style={{ color: c(palette.muted), fontSize: 14 }} />
      </Card>
    );
  const recent = props.hidden ? [] : (props.recent ?? []).slice(0, rowsFor(size, 0, 3, 24, 170));
  return (
    <Card palette={palette} uri={WIDGET_DEEP_LINKS.balance}>
      <Header palette={palette} title={props.label} meta={props.updated} />
      <TextWidget
        text={props.hidden ? "Hidden" : props.amount}
        style={{ color: c(palette.ink), fontSize: 30, fontWeight: "700" }}
      />
      {props.spent && !props.hidden ? (
        <TextWidget text={props.spent} style={{ color: c(palette.muted), fontSize: 12, marginTop: 2 }} />
      ) : null}
      {recent.length ? (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent", marginTop: 10 }}>
          {recent.map((item, index) => (
            <Row key={`${item.title}-${index}`} last={index === recent.length - 1}>
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget
                  text={item.title}
                  maxLines={1}
                  truncate="END"
                  style={{ color: c(palette.ink), fontSize: 13 }}
                />
              </FlexWidget>
              <TextWidget
                text={item.amount}
                style={{ color: c(item.credit ? palette.accent : palette.ink), fontSize: 13, fontWeight: "600" }}
              />
            </Row>
          ))}
        </FlexWidget>
      ) : null}
      <Grow />
      <Button palette={palette} label="Scan & pay" uri={WIDGET_DEEP_LINKS.scan} />
    </Card>
  );
}
