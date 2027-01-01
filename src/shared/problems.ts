import type { Problem as GateProblem } from "../core/gate";

export type Problem = GateProblem | "asleep";

type Explanation = { label: string; title: string; text: string };

export const PROBLEMS: Record<Problem, Explanation> = {
  blocked: {
    label: "Blocked",
    title: "The network may be blocking this",
    text: "The other device is online, but the two can't connect directly. Put both on the same Wi-Fi, but not a guest network. Tapshow keeps trying.",
  },
  asleep: {
    label: "No answer",
    title: "The screen stopped answering",
    text: "It may have gone to sleep. Wake it with its remote or a tap. If nothing changes, reload its page. Your last pick appears when it's back.",
  },
  "peer-outdated": {
    label: "Reload screen",
    title: "The other device needs a reload",
    text: "It has an older version of Tapshow open. Reload its page and it connects by itself.",
  },
  "self-outdated": {
    label: "Reload page",
    title: "This page needs a reload",
    text: "The other device has a newer version of Tapshow. Reload this page to connect.",
  },
};
