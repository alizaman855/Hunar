"use client";

import { Check, PlusCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

export type FacetOption = { value: string; label: string; count: number };

type Props = {
  title: string;
  options: FacetOption[];
  selected: string[];
  onChange: (values: string[]) => void;
};

export function FacetedFilter({ title, options, selected, onChange }: Props) {
  const set = new Set(selected);
  const toggle = (value: string) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange([...next]);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="border-dashed">
          <PlusCircle className="size-4" />
          {title}
          {set.size > 0 && (
            <>
              <Separator orientation="vertical" className="mx-1 h-4" />
              {set.size > 2 ? (
                <Badge variant="secondary" className="rounded-sm px-1 font-normal">
                  {set.size} selected
                </Badge>
              ) : (
                options
                  .filter((o) => set.has(o.value))
                  .map((o) => (
                    <Badge key={o.value} variant="secondary" className="max-w-24 truncate rounded-sm px-1 font-normal">
                      {o.label}
                    </Badge>
                  ))
              )}
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-0" align="start">
        <Command>
          <CommandInput placeholder={title} />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => {
                const active = set.has(o.value);
                return (
                  <CommandItem key={o.value} value={`${o.label} ${o.value}`} onSelect={() => toggle(o.value)}>
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded-sm border",
                        active ? "border-primary bg-primary text-primary-foreground" : "border-border [&_svg]:invisible",
                      )}
                    >
                      <Check className="size-3" />
                    </span>
                    <span className="truncate">{o.label}</span>
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">{o.count}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {set.size > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={() => onChange([])} className="justify-center">
                    Clear filter
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
