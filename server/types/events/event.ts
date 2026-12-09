import { TriggerEnum } from "@/types/events/trigger-enum.ts";

export interface Event {
  name: string;
  trigger: TriggerEnum;
  level_nid: string | null;
  condition: string;
  commands: [];
  only_once: boolean;
  priority: number;
  _source: string[];
  // Английский канон, сохраняемый в events.json рядом с переведённым _source.
  // Движок исполняет _source; _source_original нужен для повторного перевода.
  _source_original?: string[];
  _translations?: Record<string, string[]>;
}