export const campusResources = [
  {
    id: "calendar",
    title: "Academic calendar",
    detail: "Term dates, exams, breaks and deadlines",
    url: "https://constructor.university/student-life/academic-calendars/2026-2027",
  },
  {
    id: "transport",
    title: "Transport",
    detail: "Departures for 94, 95 and RS1",
    url: "https://fahrplaner.vbn.de",
  },
  {
    id: "food",
    title: "Food",
    detail: "Menus and opening hours",
    url: "https://wonderl.ink/@scolarest",
  },
] as const;

export type CampusResourceId = (typeof campusResources)[number]["id"];

export function campusResource(id: string | undefined) {
  return campusResources.find((resource) => resource.id === id);
}
