"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { saveLocation } from "@/server/actions/products";
import { FormError, SubmitButton, TextField } from "./form";
import { useActionForm } from "./use-action-form";

type Values = { id: string; name: string; address: string };

export function LocationDialog({ location }: { location?: Values }) {
  const [open, setOpen] = useState(false);
  const title = location ? "Edit location" : "Add location";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={location ? "outline" : "default"}>{location ? "Edit" : title}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>A place where you keep stock, such as a shop or stockroom.</DialogDescription>
        </DialogHeader>
        <LocationForm location={location} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function LocationForm({ location, onDone }: { location?: Values; onDone: () => void }) {
  const form = useActionForm(
    (data) => saveLocation(location?.id ?? null, data),
    () => {
      toast.success(location ? "Location saved" : "Location added");
      onDone();
    },
  );
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4">
      <TextField label="Name" name="name" defaultValue={location?.name} error={form.fieldErrors.name} />
      <TextField
        label="Address"
        name="address"
        optional
        defaultValue={location?.address}
        error={form.fieldErrors.address}
      />
      <FormError>{form.error}</FormError>
      <DialogFooter>
        <SubmitButton pending={form.pending}>{location ? "Save location" : "Add location"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
