"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Bath,
  Bed,
  Building2,
  ImagePlus,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Rotate3d,
  Ruler,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { propertyPhotoList, propertyTourList } from "@/lib/property-input";
import { parseNearby } from "@/lib/location";
import { propertyStatusBadge } from "@/lib/ui";
import type { Property } from "@/lib/types";

interface PropertiesManagerProps {
  properties: Property[];
  defaultCity: string;
  defaultCurrency: string;
}

interface PropertyForm {
  title: string;
  description: string;
  type: string;
  purpose: "Sale" | "Rent";
  price: string;
  currency: string;
  city: string;
  location: string;
  bedrooms: string;
  bathrooms: string;
  area: string;
  area_unit: string;
  features: string;
  latitude: string;
  longitude: string;
  nearby_schools: string;
  nearby_hospitals: string;
  nearby_markets: string;
  images: string[];
  status: Property["status"];
  featured: boolean;
  market_value: string;
  valuation_verified: boolean;
  valuation_source: string;
  tour_url: string;
  tour_images: string[];
}

interface NewPhoto {
  file: File;
  preview: string;
}

const TYPES = ["Flat", "Apartment", "Villa", "House", "Townhouse", "Plot", "Commercial", "Shop", "Studio", "Penthouse"];
const STATUSES: Property["status"][] = ["Available", "Reserved", "Sold", "Rented"];
const CURRENCIES = ["USD", "AED", "GBP", "EUR", "PKR", "INR", "CAD", "AUD"];
const MAX_PHOTOS = 8;
const MAX_TOUR_IMAGES = 4;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const PHOTO_EXT = ["jpg", "jpeg", "png", "webp"];

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80";

function emptyForm(city: string, currency: string): PropertyForm {
  return {
    title: "",
    description: "",
    type: "Flat",
    purpose: "Sale",
    price: "",
    currency,
    city,
    location: "",
    bedrooms: "2",
    bathrooms: "2",
    area: "",
    area_unit: "sq ft",
    features: "",
    latitude: "",
    longitude: "",
    nearby_schools: "",
    nearby_hospitals: "",
    nearby_markets: "",
    images: [],
    status: "Available",
    featured: false,
    market_value: "",
    valuation_verified: false,
    valuation_source: "",
    tour_url: "",
    tour_images: [],
  };
}

function formFromProperty(p: Property): PropertyForm {
  const nearby = parseNearby(p.nearby);
  return {
    title: p.title,
    description: p.description,
    type: p.type,
    purpose: p.purpose,
    price: String(p.price),
    currency: p.currency,
    city: p.city,
    location: p.location,
    bedrooms: String(p.bedrooms),
    bathrooms: String(p.bathrooms),
    area: String(p.area),
    area_unit: p.area_unit,
    features: p.features,
    latitude: typeof p.latitude === "number" ? String(p.latitude) : "",
    longitude: typeof p.longitude === "number" ? String(p.longitude) : "",
    nearby_schools: nearby.schools.join(", "),
    nearby_hospitals: nearby.hospitals.join(", "),
    nearby_markets: nearby.markets.join(", "),
    images: propertyPhotoList(p),
    status: p.status,
    featured: Boolean(p.featured),
    market_value: typeof p.market_value === "number" && p.market_value > 0 ? String(p.market_value) : "",
    valuation_verified: Boolean(p.valuation_verified),
    valuation_source: p.valuation_source || "",
    tour_url: p.tour_url || "",
    tour_images: propertyTourList(p),
  };
}

export function PropertiesManager({ properties, defaultCity, defaultCurrency }: PropertiesManagerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | Property["status"]>("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Property | null>(null);
  const [form, setForm] = useState<PropertyForm>(() => emptyForm(defaultCity, defaultCurrency));
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [linkInput, setLinkInput] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [newTourPhotos, setNewTourPhotos] = useState<NewPhoto[]>([]);
  const [tourError, setTourError] = useState("");
  const [tourLinkInput, setTourLinkInput] = useState("");
  const tourPhotoInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [descriptionError, setDescriptionError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");

  const newPhotosRef = useRef<NewPhoto[]>([]);
  useEffect(() => {
    newPhotosRef.current = newPhotos;
  }, [newPhotos]);
  const newTourPhotosRef = useRef<NewPhoto[]>([]);
  useEffect(() => {
    newTourPhotosRef.current = newTourPhotos;
  }, [newTourPhotos]);
  useEffect(() => {
    return () => {
      newPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview));
      newTourPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview));
    };
  }, []);

  const currencyChoices = useMemo(() => {
    const set = new Set(CURRENCIES);
    properties.forEach((p) => set.add(p.currency));
    return Array.from(set);
  }, [properties]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return properties.filter((p) => {
      if (statusFilter !== "All" && p.status !== statusFilter) return false;
      if (!q) return true;
      return [p.title, p.city, p.location, p.type, p.purpose].join(" ").toLowerCase().includes(q);
    });
  }, [properties, query, statusFilter]);

  const counts = {
    All: properties.length,
    Available: properties.filter((p) => p.status === "Available").length,
    Reserved: properties.filter((p) => p.status === "Reserved").length,
    Sold: properties.filter((p) => p.status === "Sold").length,
    Rented: properties.filter((p) => p.status === "Rented").length,
  };

  function clearNewPhotos() {
    newPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    setNewPhotos([]);
    setPhotoError("");
    setLinkInput("");
    newTourPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    setNewTourPhotos([]);
    setTourError("");
    setTourLinkInput("");
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm(defaultCity, currencyChoices[0] || "USD"));
    clearNewPhotos();
    setError("");
    setDescriptionError("");
    setModalOpen(true);
  }

  function openEdit(p: Property) {
    setEditing(p);
    setForm(formFromProperty(p));
    clearNewPhotos();
    setError("");
    setDescriptionError("");
    setModalOpen(true);
  }

  function closeModal(force = false) {
    if (saving && !force) return;
    setModalOpen(false);
    clearNewPhotos();
  }

  function set<K extends keyof PropertyForm>(key: K, value: PropertyForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function totalPhotos() {
    return form.images.length + newPhotos.length;
  }

  function onPickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setPhotoError("");
    const room = MAX_PHOTOS - totalPhotos();
    if (room <= 0) {
      setPhotoError(`You can add up to ${MAX_PHOTOS} photos.`);
      return;
    }
    const accepted: NewPhoto[] = [];
    let msg = "";
    for (const file of files) {
      if (accepted.length >= room) {
        msg = `Only ${room} more photo${room === 1 ? "" : "s"} can be added.`;
        break;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!PHOTO_EXT.includes(ext)) {
        msg = "Upload JPG, PNG or WEBP photos.";
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        msg = "Each photo must be 8 MB or smaller.";
        continue;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }
    if (accepted.length > 0) setNewPhotos((prev) => [...prev, ...accepted]);
    setPhotoError(msg);
  }

  function removeExistingPhoto(index: number) {
    set(
      "images",
      form.images.filter((_, i) => i !== index)
    );
    setPhotoError("");
  }

  function removeNewPhoto(index: number) {
    setNewPhotos((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
    setPhotoError("");
  }

  function addPhotoLink() {
    const link = linkInput.trim();
    if (!link) return;
    if (!/^https?:\/\//i.test(link)) {
      setPhotoError("Photo link must start with http:// or https://.");
      return;
    }
    if (form.images.includes(link)) {
      setPhotoError("This photo link is already added.");
      return;
    }
    if (totalPhotos() >= MAX_PHOTOS) {
      setPhotoError(`You can add up to ${MAX_PHOTOS} photos.`);
      return;
    }
    set("images", [...form.images, link]);
    setLinkInput("");
    setPhotoError("");
  }

  function totalTourImages() {
    return form.tour_images.length + newTourPhotos.length;
  }

  function onPickTourPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setTourError("");
    const room = MAX_TOUR_IMAGES - totalTourImages();
    if (room <= 0) {
      setTourError(`You can add up to ${MAX_TOUR_IMAGES} 360 tour images.`);
      return;
    }
    const accepted: NewPhoto[] = [];
    let msg = "";
    for (const file of files) {
      if (accepted.length >= room) {
        msg = `Only ${room} more 360 image${room === 1 ? "" : "s"} can be added.`;
        break;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!PHOTO_EXT.includes(ext)) {
        msg = "Upload JPG, PNG or WEBP 360 images.";
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        msg = "Each 360 image must be 8 MB or smaller.";
        continue;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }
    if (accepted.length > 0) setNewTourPhotos((prev) => [...prev, ...accepted]);
    setTourError(msg);
  }

  function removeTourImage(index: number) {
    set("tour_images", form.tour_images.filter((_, i) => i !== index));
    setTourError("");
  }

  function removeNewTourPhoto(index: number) {
    setNewTourPhotos((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
    setTourError("");
  }

  function addTourLink() {
    const link = tourLinkInput.trim();
    if (!link) return;
    if (!/^https?:\/\//i.test(link)) {
      setTourError("360 image link must start with http:// or https://.");
      return;
    }
    if (form.tour_images.includes(link)) {
      setTourError("This 360 image link is already added.");
      return;
    }
    if (totalTourImages() >= MAX_TOUR_IMAGES) {
      setTourError(`You can add up to ${MAX_TOUR_IMAGES} 360 tour images.`);
      return;
    }
    set("tour_images", [...form.tour_images, link]);
    setTourLinkInput("");
    setTourError("");
  }

  async function generateDescription() {
    if (generating) return;
    setDescriptionError("");
    if (form.title.trim().length < 3) {
      setDescriptionError("Enter a property title first.");
      return;
    }
    const hasDetail = Boolean(
      form.city.trim() ||
        form.location.trim() ||
        form.features.trim() ||
        Number(form.area) > 0 ||
        Number(form.bedrooms) > 0 ||
        Number(form.bathrooms) > 0 ||
        form.nearby_schools.trim() ||
        form.nearby_hospitals.trim() ||
        form.nearby_markets.trim()
    );
    if (!hasDetail) {
      setDescriptionError("Add a location, size, bedrooms or features first.");
      return;
    }
    if (form.description.trim() && !window.confirm("Replace the current description with a new one?")) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/assistant/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          type: form.type,
          purpose: form.purpose,
          price: Number(form.price || 0),
          currency: form.currency,
          city: form.city.trim(),
          location: form.location.trim(),
          bedrooms: Number(form.bedrooms || 0),
          bathrooms: Number(form.bathrooms || 0),
          area: Number(form.area || 0),
          area_unit: form.area_unit,
          features: form.features.trim(),
          nearby_schools: form.nearby_schools.trim(),
          nearby_hospitals: form.nearby_hospitals.trim(),
          nearby_markets: form.nearby_markets.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; description?: string };
      if (!res.ok || !data.description) {
        setDescriptionError(data.error || "Could not generate a description. Please try again.");
        return;
      }
      set("description", data.description);
    } catch {
      setDescriptionError("Could not reach the server. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    if (form.title.trim().length < 3) return setError("Enter a property title.");
    const price = Number(form.price);
    if (form.price.trim() === "" || !Number.isFinite(price) || price < 0) return setError("Enter a valid price.");
    if (form.market_value.trim()) {
      const market = Number(form.market_value);
      if (!Number.isFinite(market) || market < 0) return setError("Enter a valid market valuation.");
    }
    if (form.valuation_verified && !form.market_value.trim()) {
      return setError("Enter the market valuation amount before marking it verified.");
    }
    if (form.tour_url.trim() && !/^https?:\/\//i.test(form.tour_url.trim())) {
      return setError("Virtual tour link must start with http:// or https://.");
    }
    const latText = form.latitude.trim();
    const lngText = form.longitude.trim();
    if ((latText && !lngText) || (!latText && lngText)) return setError("Enter both latitude and longitude, or leave both empty.");
    if (latText && lngText) {
      const lat = Number(latText);
      const lng = Number(lngText);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) return setError("Latitude must be between -90 and 90.");
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) return setError("Longitude must be between -180 and 180.");
    }
    if (totalPhotos() > MAX_PHOTOS) return setError(`You can add up to ${MAX_PHOTOS} photos.`);
    if (totalTourImages() > MAX_TOUR_IMAGES) return setError(`You can add up to ${MAX_TOUR_IMAGES} 360 tour images.`);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.set("title", form.title.trim());
      fd.set("description", form.description.trim());
      fd.set("type", form.type);
      fd.set("purpose", form.purpose);
      fd.set("price", String(Math.round(price)));
      fd.set("currency", form.currency);
      fd.set("city", form.city.trim());
      fd.set("location", form.location.trim());
      fd.set("latitude", form.latitude.trim());
      fd.set("longitude", form.longitude.trim());
      fd.set("nearby_schools", form.nearby_schools.trim());
      fd.set("nearby_hospitals", form.nearby_hospitals.trim());
      fd.set("nearby_markets", form.nearby_markets.trim());
      fd.set("bedrooms", String(Number(form.bedrooms || 0)));
      fd.set("bathrooms", String(Number(form.bathrooms || 0)));
      fd.set("area", String(Number(form.area || 0)));
      fd.set("area_unit", form.area_unit);
      fd.set("features", form.features.trim());
      fd.set("status", form.status);
      fd.set("featured", form.featured ? "1" : "0");
      fd.set("images", JSON.stringify(form.images));
      newPhotos.forEach((photo) => fd.append("photos", photo.file));
      fd.set("market_value", form.market_value.trim());
      fd.set("valuation_verified", form.valuation_verified ? "1" : "0");
      fd.set("valuation_source", form.valuation_source.trim());
      fd.set("tour_url", form.tour_url.trim());
      fd.set("tour_images", JSON.stringify(form.tour_images));
      newTourPhotos.forEach((photo) => fd.append("tour_photos", photo.file));

      const res = await fetch(editing ? `/api/properties/${editing.id}` : "/api/properties", {
        method: editing ? "PATCH" : "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save this property. Please try again.");
        return;
      }
      closeModal(true);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(p: Property, status: Property["status"]) {
    if (statusBusyId !== null || status === p.status) return;
    setStatusBusyId(p.id);
    setActionError("");
    try {
      const res = await fetch(`/api/properties/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Could not update the status.");
        return;
      }
      router.refresh();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setStatusBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/properties/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error || "Could not remove this property.");
        return;
      }
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setDeleteError("Could not reach the server. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Properties</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Your listings.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Add houses, flats, plots and commercial spaces. Everything here appears on your public page and is used by your AI assistant to answer buyers.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Add property
        </button>
      </div>

      {/* Toolbar */}
      <div className="rounded-[22px] border border-line bg-white p-3.5 shadow-soft sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search properties</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, area or type…"
              className="field h-11 rounded-full border-line bg-cream-light pl-10"
            />
          </label>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {(["All", "Available", "Reserved", "Sold", "Rented"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-2 text-[12px] font-extrabold transition-colors",
                  statusFilter === status ? "bg-forest text-cream-light" : "bg-cream-light text-[#56635c] hover:text-forest"
                )}
              >
                {status} <span className="opacity-60">{counts[status]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{actionError}</p>
      )}

      {/* List */}
      {properties.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <Building2 className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">Add your first property.</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            Publish a listing with its price, features and photos. It will appear on your public page right away and
            your assistant can tell visitors all about it.
          </p>
          <button type="button" onClick={openCreate} className="btn btn-primary btn-sm mt-5">
            <Plus className="size-4" /> Add property
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-14 text-center">
          <p className="font-display text-2xl font-semibold text-ink">No properties match.</p>
          <p className="mt-2 text-sm text-stone-500">Try a different search or status filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatusFilter("All");
            }}
            className="btn btn-outline btn-sm mt-4"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const photos = propertyPhotoList(p);
            return (
              <article key={p.id} className="flex flex-col overflow-hidden rounded-[22px] border border-line bg-white shadow-soft transition-shadow hover:shadow-card">
                <div className="relative">
                  <img src={photos[0] || FALLBACK_IMAGE} alt={p.title} className="h-44 w-full object-cover" loading="lazy" />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-forest shadow-soft">
                      {p.type} · {p.purpose}
                    </span>
                    {p.featured === 1 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[10px] font-extrabold text-white shadow-soft">
                        <Star className="size-3 fill-current" /> Featured
                      </span>
                    )}
                  </div>
                  <span className={cn("absolute right-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-soft", propertyStatusBadge(p.status))}>
                    {p.status}
                  </span>
                  {photos.length > 1 && (
                    <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2.5 py-1 text-[10px] font-extrabold text-white">
                      {photos.length} photos
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-[22px] font-semibold leading-none tracking-[-0.02em] text-ink">
                        {formatMoney(p.price, p.currency)}
                      </p>
                      <h3 className="mt-2 truncate text-[14px] font-extrabold text-ink">{p.title}</h3>
                      <p className="mt-1 flex items-center gap-1.5 truncate text-[11.5px] text-stone-500">
                        <MapPin className="size-3.5 shrink-0 text-clay" /> {[p.location, p.city].filter(Boolean).join(", ")}
                      </p>
                      {p.market_value && p.valuation_verified ? (
                        <p className="mt-1 flex items-center gap-1 truncate text-[10.5px] font-bold text-forest">
                          <BadgeCheck className="size-3.5 shrink-0" /> Verified valuation {formatMoney(p.market_value, p.currency)}
                        </p>
                      ) : null}
                      {(propertyTourList(p).length > 0 || p.tour_url) && (
                        <p className="mt-1 flex items-center gap-1 truncate text-[10.5px] font-bold text-[#315a78]">
                          <Rotate3d className="size-3.5 shrink-0" /> Virtual tour
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11.5px] font-bold text-[#4b5952]">
                    {p.bedrooms > 0 && <span className="inline-flex items-center gap-1"><Bed className="size-3.5 text-moss" /> {p.bedrooms} bed</span>}
                    {p.bathrooms > 0 && <span className="inline-flex items-center gap-1"><Bath className="size-3.5 text-moss" /> {p.bathrooms} bath</span>}
                    {p.area > 0 && <span className="inline-flex items-center gap-1"><Ruler className="size-3.5 text-moss" /> {p.area.toLocaleString("en-US")} {p.area_unit}</span>}
                  </div>
                  <div className="mt-auto pt-4">
                    <label className="mb-2 flex items-center gap-2 text-[11px] font-extrabold text-[#56635c]">
                      <span>Mark as</span>
                      <select
                        aria-label={`Status for ${p.title}`}
                        value={p.status}
                        disabled={statusBusyId !== null}
                        onChange={(e) => void changeStatus(p, e.target.value as Property["status"])}
                        className="h-8 min-w-0 flex-1 rounded-full border border-line bg-cream-light px-3 text-[11.5px] font-extrabold text-forest disabled:opacity-60"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-center gap-2 border-t border-line pt-3.5">
                      <button type="button" onClick={() => openEdit(p)} className="btn btn-outline btn-sm flex-1">
                        <Pencil className="size-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(p);
                        }}
                        className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-stone-500 transition-colors hover:border-clay/40 hover:bg-clay-light hover:text-clay-dark"
                        aria-label={`Delete ${p.title}`}
                        title="Delete property"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => closeModal()}
        title={editing ? "Edit property" : "Add a property"}
        description={editing ? "Update the details buyers and your assistant will see." : "New listings go live on your public page as soon as you save."}
        wide
      >
        <form onSubmit={save} className="space-y-5" noValidate>
          <div>
            <label htmlFor="prop-title" className="label">Property title</label>
            <input id="prop-title" value={form.title} onChange={(e) => set("title", e.target.value)} className="field" placeholder="e.g. 2 BHK Flat in Model Town" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prop-purpose" className="label">Purpose</label>
              <select id="prop-purpose" value={form.purpose} onChange={(e) => set("purpose", e.target.value as PropertyForm["purpose"])} className="field">
                <option value="Sale">For sale</option>
                <option value="Rent">For rent</option>
              </select>
            </div>
            <div>
              <label htmlFor="prop-type" className="label">Property type</label>
              <select id="prop-type" value={form.type} onChange={(e) => set("type", e.target.value)} className="field">
                {!TYPES.includes(form.type) && <option value={form.type}>{form.type}</option>}
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prop-price" className="label">Price</label>
              <input id="prop-price" inputMode="numeric" value={form.price} onChange={(e) => set("price", e.target.value.replace(/[^\d.]/g, ""))} className="field" placeholder="e.g. 2850000" />
              <p className="mt-1.5 text-[11px] text-stone-500">Use the full amount. For rent, use the amount you want to display.</p>
            </div>
            <div>
              <label htmlFor="prop-currency" className="label">Currency</label>
              <select id="prop-currency" value={form.currency} onChange={(e) => set("currency", e.target.value)} className="field">
                {currencyChoices.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prop-city" className="label">City</label>
              <input id="prop-city" value={form.city} onChange={(e) => set("city", e.target.value)} className="field" placeholder="e.g. Ludhiana" />
            </div>
            <div>
              <label htmlFor="prop-location" className="label">Area / neighbourhood</label>
              <input id="prop-location" value={form.location} onChange={(e) => set("location", e.target.value)} className="field" placeholder="e.g. Model Town" />
            </div>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <div>
                <label htmlFor="prop-beds" className="label">Bedrooms</label>
                <input id="prop-beds" type="number" min={0} max={30} value={form.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} className="field" />
              </div>
              <div>
                <label htmlFor="prop-baths" className="label">Bathrooms</label>
                <input id="prop-baths" type="number" min={0} max={30} value={form.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} className="field" />
              </div>
              <div>
                <label htmlFor="prop-area" className="label">Size</label>
                <input id="prop-area" inputMode="numeric" value={form.area} onChange={(e) => set("area", e.target.value.replace(/[^\d]/g, ""))} className="field" placeholder="e.g. 1250" />
              </div>
            </div>
            <div>
              <label htmlFor="prop-status" className="label">Status</label>
              <select id="prop-status" value={form.status} onChange={(e) => set("status", e.target.value as PropertyForm["status"])} className="field">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prop-unit" className="label">Size unit</label>
              <select id="prop-unit" value={form.area_unit} onChange={(e) => set("area_unit", e.target.value)} className="field">
                {["sq ft", "sq yd", "sq m", "marla", "kanal", "acre"].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Photos */}
          <div className="rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label mb-0">Property photos <span className="font-medium text-stone-400">({totalPhotos()}/{MAX_PHOTOS})</span></span>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={totalPhotos() >= MAX_PHOTOS || saving}
                className="btn btn-outline btn-sm"
              >
                <ImagePlus className="size-3.5" /> Upload photos
              </button>
            </div>
            <input
              ref={photoInputRef}
              id="prop-photos"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={onPickPhotos}
              className="sr-only"
            />
            {totalPhotos() > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {form.images.map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative overflow-hidden rounded-xl border border-line bg-cream-light">
                    <img src={url} alt={`Photo ${index + 1}`} className="h-24 w-full object-cover" />
                    {index === 0 && (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-forest px-2 py-0.5 text-[9px] font-extrabold text-cream-light">Main</span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeExistingPhoto(index)}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/95 text-clay-dark shadow-soft transition-colors hover:bg-clay-light"
                      aria-label={`Remove photo ${index + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {newPhotos.map((photo, index) => {
                  const shownIndex = form.images.length + index;
                  return (
                    <div key={photo.preview} className="relative overflow-hidden rounded-xl border border-dashed border-forest/40 bg-cream-light">
                      <img src={photo.preview} alt={`New photo ${index + 1}`} className="h-24 w-full object-cover" />
                      {shownIndex === 0 && (
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-forest px-2 py-0.5 text-[9px] font-extrabold text-cream-light">Main</span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-[9px] font-bold text-white">New</span>
                      <button
                        type="button"
                        onClick={() => removeNewPhoto(index)}
                        className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/95 text-clay-dark shadow-soft transition-colors hover:bg-clay-light"
                        aria-label={`Remove new photo ${index + 1}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line bg-cream-light px-3.5 py-4 text-center text-[12px] text-stone-500">
                No photos yet. Upload photos from your device. The first photo is the main photo. A default home photo is used if you add none.
              </p>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                className="field h-10 flex-1 text-[12.5px]"
                placeholder="Or paste a photo link (https://…)"
                aria-label="Photo link"
              />
              <button type="button" onClick={addPhotoLink} disabled={!linkInput.trim() || totalPhotos() >= MAX_PHOTOS} className="btn btn-outline btn-sm">
                Add link
              </button>
            </div>
            {photoError && <p className="mt-2 text-[11.5px] font-semibold text-clay-dark">{photoError}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
              JPG, PNG or WEBP, up to 8 MB each, up to {MAX_PHOTOS} photos. Photos are stored on this server.
            </p>
          </div>

          {/* Verified market valuation */}
          <div className="rounded-2xl border border-line bg-white p-4">
            <span className="label mb-0 flex items-center gap-1.5">
              <BadgeCheck className="size-4 text-clay" /> Verified market valuation <span className="font-medium text-stone-400">(optional)</span>
            </span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              The price above is your asking price. A market valuation is a separate estimate of what the property is worth.
              Only valuations marked as verified appear as &quot;Verified market valuation&quot; in the public price comparison.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prop-market-value" className="label">Market valuation</label>
                <input
                  id="prop-market-value"
                  inputMode="numeric"
                  value={form.market_value}
                  onChange={(e) => set("market_value", e.target.value.replace(/[^\d.]/g, ""))}
                  className="field"
                  placeholder="e.g. 590000"
                />
              </div>
              <div>
                <label htmlFor="prop-valuation-source" className="label">Valuation source <span className="font-medium text-stone-400">(optional)</span></label>
                <input
                  id="prop-valuation-source"
                  value={form.valuation_source}
                  onChange={(e) => set("valuation_source", e.target.value)}
                  className="field"
                  placeholder="e.g. Independent valuer"
                />
              </div>
            </div>
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-cream-light p-3.5">
              <input
                type="checkbox"
                checked={form.valuation_verified}
                onChange={(e) => set("valuation_verified", e.target.checked)}
                className="mt-0.5 size-4 accent-[#163f33]"
              />
              <span>
                <span className="block text-[13px] font-extrabold text-ink">Mark this valuation as verified</span>
                <span className="mt-0.5 block text-[11.5px] text-stone-500">Verified valuations show next to the asking price on your public page.</span>
              </span>
            </label>
          </div>

          {/* Virtual tour */}
          <div className="rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label mb-0 flex items-center gap-1.5">
                <Rotate3d className="size-4 text-clay" /> Virtual property tour <span className="font-medium text-stone-400">(optional)</span>
              </span>
              <button
                type="button"
                onClick={() => tourPhotoInputRef.current?.click()}
                disabled={totalTourImages() >= MAX_TOUR_IMAGES || saving}
                className="btn btn-outline btn-sm"
              >
                <ImagePlus className="size-3.5" /> Upload 360 images
              </button>
            </div>
            <input
              ref={tourPhotoInputRef}
              id="prop-tour-photos"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={onPickTourPhotos}
              className="sr-only"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              Add an external virtual tour link, uploaded 360-degree images, or both. Customers can explore the property
              from the public page.
            </p>
            <div className="mt-3">
              <label htmlFor="prop-tour-url" className="label">External virtual tour link <span className="font-medium text-stone-400">(optional)</span></label>
              <input
                id="prop-tour-url"
                value={form.tour_url}
                onChange={(e) => set("tour_url", e.target.value)}
                className="field"
                placeholder="https://tour.example.com/property"
              />
            </div>
            {totalTourImages() > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {form.tour_images.map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative overflow-hidden rounded-xl border border-line bg-cream-light">
                    <img src={url} alt={`360 image ${index + 1}`} className="h-24 w-full object-cover" />
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[9px] font-extrabold text-white">360°</span>
                    <button
                      type="button"
                      onClick={() => removeTourImage(index)}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/95 text-clay-dark shadow-soft transition-colors hover:bg-clay-light"
                      aria-label={`Remove 360 image ${index + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {newTourPhotos.map((photo, index) => (
                  <div key={photo.preview} className="relative overflow-hidden rounded-xl border border-dashed border-forest/40 bg-cream-light">
                    <img src={photo.preview} alt={`New 360 image ${index + 1}`} className="h-24 w-full object-cover" />
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[9px] font-extrabold text-white">360° · New</span>
                    <button
                      type="button"
                      onClick={() => removeNewTourPhoto(index)}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/95 text-clay-dark shadow-soft transition-colors hover:bg-clay-light"
                      aria-label={`Remove new 360 image ${index + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line bg-cream-light px-3.5 py-4 text-center text-[12px] text-stone-500">
                No 360 images yet. Upload panorama photos or add a tour link.
              </p>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={tourLinkInput}
                onChange={(e) => setTourLinkInput(e.target.value)}
                className="field h-10 flex-1 text-[12.5px]"
                placeholder="Or paste a 360 image link (https://…)"
                aria-label="360 image link"
              />
              <button
                type="button"
                onClick={addTourLink}
                disabled={!tourLinkInput.trim() || totalTourImages() >= MAX_TOUR_IMAGES}
                className="btn btn-outline btn-sm"
              >
                Add link
              </button>
            </div>
            {tourError && <p className="mt-2 text-[11.5px] font-semibold text-clay-dark">{tourError}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
              Use wide 360-degree photos in JPG, PNG or WEBP, up to 8 MB each, up to {MAX_TOUR_IMAGES} images.
            </p>
          </div>

          <div>
            <label htmlFor="prop-features" className="label">Features <span className="font-medium text-stone-400">(optional)</span></label>
            <input id="prop-features" value={form.features} onChange={(e) => set("features", e.target.value)} className="field" placeholder="Parking, Balcony, Lift, Park facing" />
            <p className="mt-1.5 text-[11px] text-stone-500">Separate each feature with a comma. Your assistant uses these in answers.</p>
          </div>

          <div className="rounded-2xl border border-line bg-white p-4">
            <span className="label mb-0">Location on map &amp; nearby facilities <span className="font-medium text-stone-400">(optional)</span></span>
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              Add latitude and longitude so buyers can see the property on a map. Copy the coordinates from Google Maps. Nearby places show on the public page only when you fill them in.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prop-latitude" className="label">Latitude</label>
                <input id="prop-latitude" inputMode="decimal" value={form.latitude} onChange={(e) => set("latitude", e.target.value)} className="field" placeholder="e.g. 30.908" />
              </div>
              <div>
                <label htmlFor="prop-longitude" className="label">Longitude</label>
                <input id="prop-longitude" inputMode="decimal" value={form.longitude} onChange={(e) => set("longitude", e.target.value)} className="field" placeholder="e.g. 75.857" />
              </div>
              <div>
                <label htmlFor="prop-schools" className="label">Nearby schools</label>
                <input id="prop-schools" value={form.nearby_schools} onChange={(e) => set("nearby_schools", e.target.value)} className="field" placeholder="e.g. Sacred Heart Convent School" />
              </div>
              <div>
                <label htmlFor="prop-hospitals" className="label">Nearby hospitals</label>
                <input id="prop-hospitals" value={form.nearby_hospitals} onChange={(e) => set("nearby_hospitals", e.target.value)} className="field" placeholder="e.g. Christian Medical College (CMC)" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="prop-markets" className="label">Nearby markets</label>
                <input id="prop-markets" value={form.nearby_markets} onChange={(e) => set("nearby_markets", e.target.value)} className="field" placeholder="e.g. Model Town Market" />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-stone-500">Separate each place with a comma. Up to 8 places in each list.</p>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="prop-description" className="label mb-0">
                Description <span className="font-medium text-stone-400">(optional)</span>
              </label>
              <button
                type="button"
                onClick={() => void generateDescription()}
                disabled={generating || saving}
                className="btn btn-outline btn-sm"
              >
                {generating ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                {generating ? "Generating…" : "Generate with AI"}
              </button>
            </div>
            <textarea
              id="prop-description"
              rows={5}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="field resize-none"
              placeholder="Describe the property, its best features and what makes it special. Or fill in the details above and use Generate with AI."
            />
            {descriptionError && (
              <p role="alert" className="mt-2 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12px] font-semibold text-clay-dark">
                {descriptionError}
              </p>
            )}
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              The generator writes from the details above only. Review and edit the text before you publish.
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
            <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} className="mt-0.5 size-4 accent-[#163f33]" />
            <span>
              <span className="block text-[13px] font-extrabold text-ink">Feature this property</span>
              <span className="mt-0.5 block text-[11.5px] text-stone-500">Featured listings appear first on your public page.</span>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{error}</p>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => closeModal()} disabled={saving} className="btn btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : editing ? "Save changes" : "Publish property"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Remove this property?"
      >
        <p className="text-[14px] leading-relaxed text-[#4f5d56]">
          <span className="font-extrabold text-ink">{deleteTarget?.title}</span> will be removed from your public page and
          from your assistant’s answers. Any visits linked to this property will also be removed. This cannot be undone.
        </p>
        {deleteError && <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{deleteError}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="btn btn-outline">Keep property</button>
          <button type="button" onClick={() => void confirmDelete()} disabled={deleting} className="btn btn-clay">
            {deleting ? <><Loader2 className="size-4 animate-spin" /> Removing…</> : <><Trash2 className="size-4" /> Remove property</>}
          </button>
        </div>
      </Modal>
    </div>
  );
}
