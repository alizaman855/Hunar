"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { countryFlag, countryName, listCountries } from "@/lib/countries";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Pinned first: the markets Hunar sells to. */
const PINNED = ["GB", "US", "AE", "AU", "CA", "DE", "IE", "NL", "FR", "SA"];

type Props = {
  value: string | null;
  onChange: (code: string | null) => void;
  id?: string;
  className?: string;
  autoOpen?: boolean;
};

export function CountrySelect({ value, onChange, id, className, autoOpen }: Props) {
  const [open, setOpen] = useState(Boolean(autoOpen));
  const countries = useMemo(() => {
    const all = listCountries();
    const pinned = PINNED.map((c) => all.find((x) => x.code === c)).filter((x) => x !== undefined);
    return { pinned, rest: all.filter((c) => !PINNED.includes(c.code)) };
  }, []);

  const pick = (code: string | null) => {
    onChange(code);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" role="combobox" aria-expanded={open} className={cn("w-full justify-between font-normal", className)}>
          <span className="truncate">
            {value ? `${countryFlag(value)} ${countryName(value)}` : <span className="text-muted-foreground">Select country</span>}
          </span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search country…" />
          <CommandList>
            <CommandEmpty>No country found.</CommandEmpty>
            {value && (
              <CommandGroup>
                <CommandItem onSelect={() => pick(null)} className="text-muted-foreground">
                  Clear
                </CommandItem>
              </CommandGroup>
            )}
            {[countries.pinned, countries.rest].map((group, i) => (
              <CommandGroup key={i} heading={i === 0 ? "Main markets" : "All countries"}>
                {group.map((c) => (
                  <CommandItem key={c.code} value={`${c.name} ${c.code}`} onSelect={() => pick(c.code)}>
                    <span aria-hidden>{countryFlag(c.code)}</span>
                    {c.name}
                    <Check className={cn("ml-auto size-4", value === c.code ? "opacity-100" : "opacity-0")} />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
