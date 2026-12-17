import React from "react";
import {
  ShieldAlert,
  GraduationCap,
  Megaphone,
  Mail,
  BookOpen,
  Sparkles,
  PieChart,
  Blocks,
  Box,
  Globe,
  KeyRound,
  Layers,
  Terminal,
  Users,
  Activity,
  FolderOpen,
} from "lucide-react";

export const ICON_OPTIONS = [
  { id: "shield-alert", label: "Shield Alert" },
  { id: "graduation-cap", label: "Graduation Cap" },
  { id: "megaphone", label: "Megaphone" },
  { id: "mail", label: "Mail" },
  { id: "book-open", label: "Book" },
  { id: "sparkles", label: "Sparkles" },
  { id: "pie-chart", label: "Analytics" },
  { id: "blocks", label: "Integrations" },
  { id: "key-round", label: "Auth Key" },
  { id: "layers", label: "Layers" },
  { id: "users", label: "Users" },
  { id: "activity", label: "Activity" },
  { id: "terminal", label: "API / CLI" },
  { id: "folder-open", label: "Files" },
  { id: "globe", label: "Web App" },
  { id: "box", label: "Default Box" },
];

const ICON_MAP = {
  "shield-alert": ShieldAlert,
  "graduation-cap": GraduationCap,
  megaphone: Megaphone,
  mail: Mail,
  "book-open": BookOpen,
  sparkles: Sparkles,
  "pie-chart": PieChart,
  blocks: Blocks,
  "key-round": KeyRound,
  layers: Layers,
  users: Users,
  activity: Activity,
  terminal: Terminal,
  "folder-open": FolderOpen,
  globe: Globe,
  box: Box,
};

export default function AppIcon({ icon, accentColor = "#4F46E5", size = 20 }) {
  const IconComponent = ICON_MAP[icon] || Box;
  return (
    <div
      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border"
      style={{
        backgroundColor: `${accentColor}14`,
        borderColor: `${accentColor}26`,
        color: accentColor,
      }}
      aria-hidden="true"
    >
      <IconComponent size={size} strokeWidth={2} />
    </div>
  );
}
