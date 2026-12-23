import { useState } from "react";
import { toast } from "sonner";
import { submitRsvp } from "@/services/api";
import { Button } from "@/components/ui/button";
import SectionReveal from "./SectionReveal";
import RsvpVideoLayer from "./RsvpVideoLayer";
import { FloralSprig, PetalRain, WeddingRings } from "./Ornaments";
import { Heart, X, CheckCircle2 } from "lucide-react";

type Attending = "yes" | "no" | null;

export default function RsvpSection() {
  const [status, setStatus] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [drinkPreference, setDrinkPreference] = useState("");
  const [customDrink, setCustomDrink] = useState("");
  const [beerPreference, setBeerPreference] = useState("");
  const [relationship, setRelationship] = useState("");
  const [attending, setAttending] = useState<Attending>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [drinkError, setDrinkError] = useState("");
  const [relationshipError, setRelationshipError] = useState("");
  const [attendingError, setAttendingError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    let valid = true;
    setStatusError("");
    setNameError("");
    setEmailError("");
    setPhoneError("");
    setDrinkError("");
    setRelationshipError("");
    setAttendingError("");

    if (!status.trim()) {
      setStatusError("Veuillez choisir votre statut.");
      valid = false;
    }

    if (!name.trim()) {
      setNameError("Veuillez indiquer votre prénom et nom.");
      valid = false;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError("Veuillez renseigner votre adresse e-mail.");
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError("Veuillez entrer une adresse e-mail valide.");
      valid = false;
    }

    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setPhoneError("Veuillez renseigner votre numéro de téléphone.");
      valid = false;
    } else if (!/^[0-9+\s().-]{7,20}$/.test(trimmedPhone)) {
      setPhoneError("Veuillez entrer un numéro de téléphone valide.");
      valid = false;
    }

    const effectiveDrink =
      drinkPreference === "Autre"
        ? customDrink.trim()
        : drinkPreference === "Bières"
          ? beerPreference.trim()
          : drinkPreference.trim();

    if (!effectiveDrink) {
      setDrinkError(
        drinkPreference === "Autre"
          ? "Veuillez préciser votre boisson souhaitée."
          : drinkPreference === "Bières"
            ? "Veuillez préciser votre bière préférée."
            : "Veuillez choisir votre boisson souhaitée.",
      );
      valid = false;
    }

    if (!relationship.trim()) {
      setRelationshipError("Veuillez choisir votre relation avec le couple.");
      valid = false;
    }

    if (attending === null) {
      setAttendingError("Veuillez choisir votre réponse.");
      valid = false;
    }
    if (!valid) return;

    setSubmitting(true);
    const result = await submitRsvp({
      status: status.trim(),
      guest_name: name.trim(),
      email: trimmedEmail,
      phone_number: trimmedPhone,
      drink_preference: effectiveDrink,
      relationship: relationship.trim(),
      attending: attending === "yes",
      message: message.trim() || undefined,
    });
    setSubmitting(false);

    if (result.success) {
      setSubmitted(true);
      toast.success(
        attending === "yes"
          ? "Merci ! Nous avons hâte de vous voir !"
          : "Merci pour votre réponse. Vous serez présent dans nos pensées.",
      );
    } else {
      toast.error("Une erreur est survenue. Veuillez réessayer.");
    }
  }

  const relationships = [
    { id: "relationship_groom", value: "Famille du marié" },
    { id: "relationship_bride", value: "Famille de la mariée" },
    { id: "relationship_groom_colleague", value: "Collègue du marié" },
    { id: "relationship_bride_colleague", value: "Collègue de la mariée" },
    { id: "relationship_groom_friend", value: "Ami (e) du marié" },
    { id: "relationship_bride_friend", value: "Ami (e) de la mariée" },
  ];

  const required = (
    <span className="text-[hsl(var(--bleu-2))]" aria-hidden="true">
      {" "}*
    </span>
  );

  const errorText = (msg: string) =>
    msg ? <p className="mt-1.5 text-xs text-destructive">{msg}</p> : null;

  return (
    <section
      id="rsvp"
      className="no-print relative overflow-hidden px-5 py-20 sm:px-8 sm:py-28"
      style={{
        background:
          "hsl(var(--bleu-nuit))",
      }}
    >
      <RsvpVideoLayer />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            "radial-gradient(70% 100% at 50% 0%, hsl(var(--bleu-2) / 0.18), transparent 70%)",
        }}
      />
      <PetalRain count={6} />
      <FloralSprig tone="dark" className="absolute bottom-0 left-0 w-36 opacity-50 sm:w-64" />
      <FloralSprig tone="dark" flip="x" className="absolute bottom-0 right-0 w-36 opacity-50 sm:w-64" />
      <SectionReveal className="relative mx-auto max-w-sm text-center sm:max-w-2xl">
        <WeddingRings width={88} className="mx-auto mb-4" />
        <p className="eyebrow" style={{ color: "hsl(var(--bleu-5))" }}>
          RSVP
        </p>
        <h2
          className="mt-3 font-display text-[2.4rem] font-light italic leading-none sm:text-[3.2rem]"
          style={{ color: "hsl(var(--bleu-brume))" }}
        >
          Votre Réponse
        </h2>
        <p className="mt-4 text-sm" style={{ color: "hsl(var(--bleu-ciel) / 0.8)" }}>
          Merci de confirmer votre présence avant le
        </p>
        <p
          className="mt-2 inline-block rounded-full px-4 py-1.5 font-display text-lg font-medium"
          style={{
            color: "hsl(var(--bleu-1))",
            background: "linear-gradient(145deg, hsl(0 0% 100%), hsl(var(--bleu-5)))",
          }}
        >
          <strong className="font-medium">1er mai 2027</strong>
        </p>

        <div className="paper-card mt-8 p-6 text-left sm:mt-10 sm:p-10">
          {submitted ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <CheckCircle2
                className="h-12 w-12"
                style={{ color: "hsl(var(--bleu-2))" }}
                strokeWidth={1.3}
              />
              <p className="font-display text-2xl italic" style={{ color: "hsl(var(--bleu-1))" }}>
                {attending === "yes"
                  ? "Avec joie, à très bientôt !"
                  : "Merci pour votre réponse."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setStatus("");
                  setName("");
                  setEmail("");
                  setPhone("");
                  setDrinkPreference("");
                  setCustomDrink("");
                  setBeerPreference("");
                  setRelationship("");
                  setAttending(null);
                  setMessage("");
                }}
                className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                Modifier ma réponse
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="grid grid-cols-[7.5rem_1fr] gap-3 sm:grid-cols-[9rem_1fr]">
                <div>
                  <label htmlFor="guest_status" className="field-label">
                    Statut{required}
                  </label>
                  <select
                    id="guest_status"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setStatusError("");
                    }}
                    className="field"
                  >
                    <option value="">Choisir</option>
                    <option value="M.">M.</option>
                    <option value="Mlle">Mlle</option>
                    <option value="M. & Mme">M. & Mme</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor="guest_name" className="field-label">
                    Votre prénom et nom{required}
                  </label>
                  <input
                    id="guest_name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError("");
                    }}
                    placeholder="Ex. Marie Dupont"
                    className="field"
                  />
                </div>
              </div>
              {(statusError || nameError) && (
                <div className="-mt-3">
                  {errorText(statusError)}
                  {errorText(nameError)}
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
              <div>
                <label htmlFor="guest_email" className="field-label">
                  Email{required}
                </label>
                <input
                  id="guest_email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError("");
                  }}
                  placeholder="Ex. marie.dupont@email.com"
                  className="field"
                />
                {errorText(emailError)}
              </div>

              <div>
                <label htmlFor="guest_phone" className="field-label">
                  Numéro de téléphone{required}
                </label>
                <input
                  id="guest_phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setPhoneError("");
                  }}
                  placeholder="Ex. +237 6XX XXX XXX"
                  className="field"
                />
                {errorText(phoneError)}
              </div>

              </div>

              <div>
                <label htmlFor="drink_preference" className="field-label">
                  Boisson souhaitée{required}
                </label>
                <select
                  id="drink_preference"
                  value={drinkPreference}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setDrinkPreference(nextValue);
                    if (nextValue !== "Autre") {
                      setCustomDrink("");
                    }
                    if (nextValue !== "Bières") {
                      setBeerPreference("");
                    }
                    setDrinkError("");
                  }}
                  className="field"
                >
                  <option value="">Choisir une boisson</option>
                  <option value="Eau">Eau</option>
                  <option value="Jus de fruits">Jus de fruits</option>
                  <option value="Coca-Cola">Coca-Cola</option>
                  <option value="Bières">Bières</option>
                  <option value="Whisky">Whisky</option>
                  <option value="Champagne">Champagne</option>
                  <option value="Autre">Autre</option>
                </select>

                {drinkPreference === "Autre" && (
                  <div className="pt-3">
                    <label htmlFor="custom_drink" className="field-label">
                      Précisez votre boisson{required}
                    </label>
                    <input
                      id="custom_drink"
                      value={customDrink}
                      onChange={(e) => {
                        setCustomDrink(e.target.value);
                        setDrinkError("");
                      }}
                      placeholder="Ex. Mojito, vin rouge..."
                      className="field"
                    />
                  </div>
                )}

                {drinkPreference === "Bières" && (
                  <div className="pt-3">
                    <label htmlFor="beer_preference" className="field-label">
                      Précisez votre bière préférée{required}
                    </label>
                    <input
                      id="beer_preference"
                      value={beerPreference}
                      onChange={(e) => {
                        setBeerPreference(e.target.value);
                        setDrinkError("");
                      }}
                      placeholder="Ex. Heineken, Primus..."
                      className="field"
                    />
                  </div>
                )}

                {errorText(drinkError)}
              </div>

              <fieldset>
                <legend className="field-label">
                  Relation avec le couple{required}
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {relationships.map((r) => (
                    <div key={r.id}>
                      <input
                        id={r.id}
                        type="radio"
                        name="relationship"
                        value={r.value}
                        checked={relationship === r.value}
                        onChange={(e) => {
                          setRelationship(e.target.value);
                          setRelationshipError("");
                        }}
                        className="peer sr-only"
                      />
                      <label htmlFor={r.id} className="choice-chip h-full">
                        <span className="dot" aria-hidden="true" />
                        <span className="leading-tight">{r.value}</span>
                      </label>
                    </div>
                  ))}
                </div>
                {errorText(relationshipError)}
              </fieldset>

              <fieldset>
                <legend className="field-label">
                  Serez-vous présent(e) ?{required}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={attending === "yes"}
                    onClick={() => {
                      setAttending("yes");
                      setAttendingError("");
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-[0.8rem] font-semibold transition-all min-[400px]:gap-2 min-[400px]:text-sm"
                    style={
                      attending === "yes"
                        ? {
                            background: "hsl(var(--bleu-nuit))",
                            color: "#fff",
                            borderColor: "hsl(var(--bleu-nuit))",
                          }
                        : {
                            background: "#fff",
                            color: "hsl(var(--bleu-1))",
                            borderColor: "hsl(var(--input))",
                          }
                    }
                  >
                    <Heart className="h-4 w-4" strokeWidth={1.6} />
                    Avec plaisir
                  </button>
                  <button
                    type="button"
                    aria-pressed={attending === "no"}
                    onClick={() => {
                      setAttending("no");
                      setAttendingError("");
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-[0.8rem] font-semibold transition-all min-[400px]:gap-2 min-[400px]:text-sm"
                    style={
                      attending === "no"
                        ? {
                            background: "hsl(var(--bleu-nuit))",
                            color: "#fff",
                            borderColor: "hsl(var(--bleu-nuit))",
                          }
                        : {
                            background: "#fff",
                            color: "hsl(var(--bleu-1))",
                            borderColor: "hsl(var(--input))",
                          }
                    }
                  >
                    <X className="h-4 w-4" strokeWidth={1.6} />
                    Dans l'impossibilité
                  </button>
                </div>
                {errorText(attendingError)}
              </fieldset>

              <div>
                <label htmlFor="message" className="field-label">
                  Un mot pour les mariés{" "}
                  <span className="font-normal text-muted-foreground">(optionnel)</span>
                </label>
                <textarea
                  id="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Vos vœux, un message..."
                  rows={3}
                  className="field resize-none"
                />
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="h-12 w-full rounded-full text-sm font-semibold tracking-[0.08em] transition-all active:scale-[0.98]"
                style={{
                  background: "linear-gradient(135deg, hsl(224 55% 30%), hsl(var(--bleu-nuit)) 70%)",
                  color: "#fff",
                  boxShadow: "0 12px 24px -12px hsl(var(--bleu-nuit) / 0.6)",
                }}
              >
                {submitting ? "Envoi en cours..." : "Envoyer ma réponse"}
              </Button>
            </form>
          )}
        </div>
      </SectionReveal>
    </section>
  );
}
