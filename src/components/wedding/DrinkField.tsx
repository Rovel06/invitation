/** Boissons proposées telles quelles dans la liste (les autres passent par « Autre ») */
export const LISTED_DRINKS = ["Eau", "Jus de fruits", "Coca-Cola", "Whisky", "Champagne"];

/** Saisie d'une boisson : choix dans la liste, et précision pour « Autre » ou « Bières » */
export interface DrinkChoice {
  choice: string;
  custom: string;
  beer: string;
}

export const EMPTY_DRINK: DrinkChoice = { choice: "", custom: "", beer: "" };

/** Retrouve la saisie correspondant à une boisson enregistrée */
export function drinkFromSaved(saved: string | null | undefined): DrinkChoice {
  const drink = saved ?? "";
  const listed = LISTED_DRINKS.includes(drink);
  return { choice: listed ? drink : drink ? "Autre" : "", custom: listed ? "" : drink, beer: "" };
}

/** Boisson à enregistrer ("" tant que la saisie est incomplète) */
export function drinkValue(d: DrinkChoice): string {
  return (d.choice === "Autre" ? d.custom : d.choice === "Bières" ? d.beer : d.choice).trim();
}

/** Message d'erreur d'une saisie incomplète ; `person` : 1 ou 2 pour un couple */
export function drinkProblem(d: DrinkChoice, person?: 1 | 2): string {
  if (drinkValue(d)) return "";
  if (person) {
    return d.choice === "Autre"
      ? `Veuillez préciser la boisson de la personne ${person}.`
      : d.choice === "Bières"
        ? `Veuillez préciser la bière préférée de la personne ${person}.`
        : `Veuillez choisir la boisson de la personne ${person}.`;
  }
  return d.choice === "Autre"
    ? "Veuillez préciser votre boisson souhaitée."
    : d.choice === "Bières"
      ? "Veuillez préciser votre bière préférée."
      : "Veuillez choisir votre boisson souhaitée.";
}

const required = (
  <span className="text-[hsl(var(--bleu-2))]" aria-hidden="true">
    {" "}*
  </span>
);

/**
 * Champ « Boisson souhaitée ». Utilisé une fois pour une personne seule et deux fois
 * pour un couple (`person` = 1 ou 2), chaque personne choisissant indépendamment.
 */
export default function DrinkField({
  person,
  value,
  onChange,
  error,
}: {
  person?: 1 | 2;
  value: DrinkChoice;
  onChange: (next: DrinkChoice) => void;
  error: string;
}) {
  // la première boisson garde les identifiants d'origine du formulaire
  const suffix = person === 2 ? "_2" : "";
  const who = person ? ` - Personne ${person}` : "";
  return (
    <div>
      <label htmlFor={`drink_preference${suffix}`} className="field-label">
        Boisson souhaitée{who}
        {required}
      </label>
      <select
        id={`drink_preference${suffix}`}
        value={value.choice}
        onChange={(e) => {
          const choice = e.target.value;
          onChange({ choice, custom: choice === "Autre" ? value.custom : "", beer: choice === "Bières" ? value.beer : "" });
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

      {value.choice === "Autre" && (
        <div className="pt-3">
          <label htmlFor={`custom_drink${suffix}`} className="field-label">
            {person ? `Précisez la boisson${who}` : "Précisez votre boisson"}
            {required}
          </label>
          <input
            id={`custom_drink${suffix}`}
            value={value.custom}
            onChange={(e) => onChange({ ...value, custom: e.target.value })}
            placeholder="Ex. Mojito, vin rouge..."
            className="field"
            maxLength={80}
          />
        </div>
      )}

      {value.choice === "Bières" && (
        <div className="pt-3">
          <label htmlFor={`beer_preference${suffix}`} className="field-label">
            {person ? `Précisez la bière préférée${who}` : "Précisez votre bière préférée"}
            {required}
          </label>
          <input
            id={`beer_preference${suffix}`}
            value={value.beer}
            onChange={(e) => onChange({ ...value, beer: e.target.value })}
            placeholder="Ex. Heineken, Primus..."
            className="field"
            maxLength={80}
          />
        </div>
      )}

      {error ? <p className="mt-1.5 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
