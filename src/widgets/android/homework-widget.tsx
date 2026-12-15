import { FlexWidget, TextWidget } from "react-native-android-widget";
import { WIDGET_DEEP_LINKS, type HomeworkWidgetData } from "@/widgets/types";
import { c, Card, Header, paletteOf, Row, rowsFor, type Size } from "./kit";

export function AndroidHomeworkWidget(props: HomeworkWidgetData, size?: Size) {
  const palette = paletteOf(props.theme);
  const items = (props.items ?? []).slice(0, rowsFor(size, 1, 4, 34, 50));
  return (
    <Card palette={palette} uri={WIDGET_DEEP_LINKS.homework}>
      <Header
        palette={palette}
        title="Homework due"
        meta={items.length > 1 ? `${props.items?.length ?? 0} upcoming` : undefined}
      />
      {items.length ? (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          {items.map((item, index) => (
            <Row key={`${item.title}-${index}`} last={index === items.length - 1}>
              <FlexWidget style={{ flexDirection: "column", flex: 1 }}>
                <TextWidget
                  text={item.title}
                  maxLines={1}
                  truncate="END"
                  style={{ color: c(palette.ink), fontSize: 14, fontWeight: "600" }}
                />
                {item.course ? (
                  <TextWidget
                    text={item.course}
                    maxLines={1}
                    truncate="END"
                    style={{ color: c(palette.muted), fontSize: 11 }}
                  />
                ) : null}
              </FlexWidget>
              <TextWidget
                text={item.due}
                style={{
                  color: c(item.urgent ? palette.warning : palette.accent),
                  fontSize: 12,
                  fontWeight: "700",
                  marginLeft: 8,
                }}
              />
            </Row>
          ))}
        </FlexWidget>
      ) : (
        <FlexWidget style={{ flexDirection: "column" }}>
          <TextWidget
            text={props.title}
            maxLines={2}
            truncate="END"
            style={{ color: c(palette.ink), fontSize: 16, fontWeight: "600" }}
          />
          {props.due ? (
            <TextWidget text={props.due} style={{ color: c(palette.accent), fontSize: 13, marginTop: 3 }} />
          ) : null}
        </FlexWidget>
      )}
    </Card>
  );
}
