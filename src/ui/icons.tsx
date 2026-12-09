import type { SVGProps } from "react";

type IconName =
  | "home"
  | "inbox"
  | "squad"
  | "tactics"
  | "transfers"
  | "fixtures"
  | "table"
  | "club"
  | "search"
  | "chevron"
  | "star"
  | "starFilled"
  | "arrowRight"
  | "trophy"
  | "cash"
  | "heart"
  | "x"
  | "play"
  | "pause"
  | "skip"
  | "bell"
  | "user"
  | "shirt"
  | "calendar"
  | "chart"
  | "check"
  | "ball";

const PATHS: Record<IconName, string> = {
  home: "M3 10.6 12 3l9 7.6V21h-6v-6H9v6H3z",
  inbox: "M3 5h18v11l-3 4H6l-3-4z M3 13h5l1.5 3h5L16 13h5",
  squad: "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M17 11a3 3 0 1 0 0-6M16 14.6c3 .4 6 2.4 6 5.4",
  tactics: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8M3 12h18",
  transfers: "M4 8h13l-3-3M20 16H7l3 3",
  fixtures: "M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h3M8 17h3M14 14h2",
  table: "M4 5h16M4 12h16M4 19h16M9 5v14M15 5v14",
  club: "M12 3l7 4v4c0 4.4-2.9 8.2-7 10-4.1-1.8-7-5.6-7-10V7z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  chevron: "M9 6l6 6-6 6",
  star: "M12 3.5l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.9l6-.8z",
  starFilled: "M12 3.5l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.9l6-.8z",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  trophy: "M8 4h8v4a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M9 20h6M12 13v7",
  cash: "M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  heart: "M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z",
  x: "M6 6l12 12M18 6L6 18",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
  skip: "M5 5l9 7-9 7zM17 5v14",
  bell: "M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5",
  shirt: "M8 3l4 2 4-2 4 3-2 4-2-1v12H8V9L6 10 4 6z",
  calendar: "M4 6h16v14H4zM8 3v4M16 3v4M4 11h16",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  check: "M5 13l4 4L19 7",
  ball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7l3.5 2.5-1.3 4.2h-4.4L8.5 9.5z",
};

export function Icon({ name, size = 16, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  const filled = name === "starFilled" || name === "play" || name === "skip" || name === "ball";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export type { IconName };
