export function watchTimetables(_changed: () => void) {
  return () => undefined;
}

export async function clearTimetables() {
  // The web app uses only the bundled timetable.
}
