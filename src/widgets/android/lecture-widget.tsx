import { FlexWidget, TextWidget } from "react-native-android-widget";
import { WIDGET_DEEP_LINKS, type LectureWidgetData } from "@/widgets/types";
import { c, Card, Header, paletteOf, Row, rowsFor, type Size } from "./kit";

export function AndroidLectureWidget(props: LectureWidgetData, size?: Size) {
  const palette = paletteOf(props.theme);
  const later = (props.later ?? []).slice(0, rowsFor(size, 0, 3, 22, 150));
  return (
    <Card palette={palette} uri={WIDGET_DEEP_LINKS.lecture}>
      <Header palette={palette} title="Next lecture" meta={props.countdown ?? props.day} />
      {props.time ? (
        <TextWidget text={props.time} style={{ color: c(palette.accent), fontSize: 22, fontWeight: "700" }} />
      ) : null}
      <TextWidget
        text={props.title}
        maxLines={2}
        truncate="END"
        style={{ color: c(palette.ink), fontSize: 16, fontWeight: "600", marginTop: 2 }}
      />
      {props.detail ? (
        <TextWidget
          text={props.detail}
          maxLines={1}
          truncate="END"
          style={{ color: c(palette.muted), fontSize: 12, marginTop: 3 }}
        />
      ) : null}
      {later.length ? (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent", marginTop: 10 }}>
          <TextWidget text="LATER" style={{ color: c(palette.muted), fontSize: 10, marginBottom: 4 }} />
          {later.map((item, index) => (
            <Row key={`${item.time}-${index}`} last={index === later.length - 1}>
              <TextWidget
                text={item.time}
                style={{ color: c(palette.accent), fontSize: 12, fontWeight: "700", marginRight: 8 }}
              />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget
                  text={item.title}
                  maxLines={1}
                  truncate="END"
                  style={{ color: c(palette.ink), fontSize: 12 }}
                />
              </FlexWidget>
              {item.room ? <TextWidget text={item.room} style={{ color: c(palette.muted), fontSize: 11 }} /> : null}
            </Row>
          ))}
        </FlexWidget>
      ) : null}
    </Card>
  );
}
