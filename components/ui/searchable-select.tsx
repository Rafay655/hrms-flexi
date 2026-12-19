'use client';

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Check, ChevronsUpDown, Globe, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type Option = {
  value: string;
  label: string;
};

type CommonProps = {
  id?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  options: Option[]; // The array of options for the select dropdown
  placeholder?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  footer?: React.ReactNode;
  emptyText?: string;
  groupLabel?: string;
  allowAll?: boolean;
  allLabel?: string;
  allValue?: string;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
  contentClassName?: string;
  widthClass?: string;
  disabled?: boolean;
  isLoading?: boolean; // Adding loading state
};

type SingleProps = CommonProps & {
  multiple?: false;
  value: string; 
  onChange: (v: string) => void;
};

type MultiProps = CommonProps & {
  multiple: true;
  value: string[]; 
  onChange: (v: string[]) => void;
};

export type SearchableSelectProps = SingleProps | MultiProps;

const DEFAULT_ALL_VALUE = "__ALL__";

const SearchableSelect: React.FC<SearchableSelectProps> = (props) => {
  const {
    id,
    "aria-label": ariaLabel,
    "aria-invalid": ariaInvalid,
    "aria-describedby": ariaDescribedBy,
    options,
    placeholder = "Select…",
    searchPlaceholder = "Search…",
    onSearchChange,
    footer,
    emptyText = "No results.",
    groupLabel = "Options",
    allowAll = true,
    allLabel = "All",
    allValue = DEFAULT_ALL_VALUE,
    icon: Icon = Globe,
    className,
    contentClassName,
    widthClass = "w-56",
    disabled = false,
    isLoading = false, // Default to false if not passed
  } = props;

  const [open, setOpen] = React.useState(false);

  // Display label based on the selected values
  const displayLabel = React.useMemo(() => {
    if ("multiple" in props && props.multiple) {
      if (!props.value || props.value.length === 0) {
        return placeholder;
      }
      if (props.value.length === 1) {
        const only = options.find((o) => o.value === props.value[0]);
        return only?.label ?? placeholder;
      }
      return `${props.value.length} selected`;
    } else {
      const val = props.value;
      if (!val) {
        return allowAll ? allLabel : placeholder;
      }
      const found = options.find((o) => o.value === val);
      return found?.label ?? placeholder;
    }
  }, [props, options, placeholder, allowAll, allLabel]);

  const handleSelectSingle = (val: string) => {
    const { onChange } = props as SingleProps;
    if (allowAll && val === allValue) {
      onChange("");
    } else {
      onChange(val);
    }
    setOpen(false);
  };

  const handleSelectMulti = (val: string) => {
    const { value: current, onChange } = props as MultiProps;

    if (allowAll && val === allValue) {
      onChange([]); // clear all
      return;
    }

    const set = new Set(current);
    if (set.has(val)) set.delete(val);
    else set.add(val);

    onChange(Array.from(set));
    // keep popover open for multi-select
  };

  const isSelected = (value: string): boolean => {
    if ("multiple" in props && props.multiple) {
      return props.value.includes(value);
    } else {
      return props.value === value;
    }
  };

  const handleItemSelect = (val: string) => {
    if ("multiple" in props && props.multiple) {
      handleSelectMulti(val);
    } else {
      handleSelectSingle(val);
    }
  };

  return (
    <Popover open={open} onOpenChange={value => { setOpen(value); if (value) onSearchChange?.(""); }}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || isLoading}
          className={cn(widthClass, "min-w-0 justify-between", className)}
        >
          <span className="inline-flex min-w-0 flex-1 items-center gap-2 text-left">
            <Icon className="size-4 shrink-0 opacity-70" />
            <span className="truncate">{displayLabel}</span>
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-70" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className={cn(widthClass, "p-0 bg-white", contentClassName)} align="start" style={{ zIndex: 200000, width: widthClass.split(" ").includes("w-full") ? "var(--radix-popover-trigger-width)" : undefined, maxWidth: "calc(100vw - 2rem)" }}>
        <Command shouldFilter={!onSearchChange}>
          <CommandInput placeholder={searchPlaceholder} onValueChange={onSearchChange} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>

            {allowAll && (
              <CommandGroup heading="Quick">
                <CommandItem
                  value={allValue}
                  onSelect={handleItemSelect}
                  className="cursor-pointer"
                >
                  <Check
                    className={cn(
                      "mr-2 size-4",
                      ("multiple" in props && props.multiple
                        ? (props.value as string[]).length === 0
                        : !props.value)
                        ? "opacity-100"
                        : "opacity-0"
                    )}
                  />
                  {allLabel}
                </CommandItem>
              </CommandGroup>
            )}

            <CommandGroup heading={groupLabel}>
              {isLoading ? (
                <div className="text-center p-4">
                  <Loader2 className="h-6 w-6 animate-spin text-[#1E1B4B]" />
                </div>
              ) : (
                options.map((opt) => (
                  <CommandItem
                    key={opt.value}
                    value={opt.label} // search by label
                    onSelect={() => handleItemSelect(opt.value)}
                    className="cursor-pointer"
                  >
                    <Check
                      className={cn(
                        "mr-2 size-4",
                        isSelected(opt.value) ? "opacity-100" : "opacity-0"
                      )}
                    />
                    {opt.label}
                  </CommandItem>
                ))
              )}
            </CommandGroup>
          </CommandList>
          {footer}
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default SearchableSelect;
