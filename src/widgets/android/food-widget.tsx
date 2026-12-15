import { FlexWidget, TextWidget } from "react-native-android-widget";
import { WIDGET_DEEP_LINKS, type FoodWidgetData } from "@/widgets/types";
import { c, Card, Header, paletteOf, Pill, Row } from "./kit";

export function AndroidFoodWidget(props: FoodWidgetData) {
  const palette = paletteOf(props.theme);
  return (
    <Card palette={palette} uri={WIDGET_DEEP_LINKS.food}>
      <Header palette={palette} title="Campus menu" meta={props.week} />
      {props.rows.length ? (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          {props.rows.map((row, index) => (
            <Row key={`${row.venue}-${index}`} last={index === props.rows.length - 1}>
              <Pill palette={palette} text={row.venue} />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget
                  text={row.title}
                  maxLines={2}
                  truncate="END"
                  style={{ color: c(palette.ink), fontSize: 13 }}
                />
              </FlexWidget>
              <TextWidget text={row.price} style={{ color: c(palette.ink), fontSize: 13, fontWeight: "700" }} />
            </Row>
          ))}
        </FlexWidget>
      ) : (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          <TextWidget
            text={props.week ? `This week's menu · ${props.week}` : "No menu published yet"}
            style={{ color: c(palette.ink), fontSize: 16, fontWeight: "600" }}
          />
          <TextWidget
            text={(props.venues ?? []).join(" · ") || "College 3 · Nordmetall & Green Hub"}
            style={{ color: c(palette.muted), fontSize: 12, marginTop: 3 }}
          />
          <TextWidget
            text="Tap to open the menu"
            style={{ color: c(palette.accent), fontSize: 12, fontWeight: "600", marginTop: 8 }}
          />
        </FlexWidget>
      )}
    </Card>
  );
}
