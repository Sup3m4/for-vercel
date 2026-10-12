import { useState, useEffect } from "react";
import { ChevronDown, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { carDatabase } from "@/data/carDatabase";
import type { EngineTypeEntry } from "@/data/carDatabase";
import { cn } from "@/lib/utils";

interface CatalogSearcherProps {
  onSearch: (brand: string, model: string, generation: string, engineType: string) => void;
}

export function CatalogSearcher({ onSearch }: CatalogSearcherProps) {
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [generation, setGeneration] = useState("");
  const [engineType, setEngineType] = useState("");
  const [engineTypes, setEngineTypes] = useState<(string | EngineTypeEntry)[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [models, setModels] = useState<string[]>([]);
  const [generations, setGenerations] = useState<string[]>([]);

  // Update models when brand changes
  useEffect(() => {
    if (brand) {
      setModels(carDatabase.models[brand as keyof typeof carDatabase.models] || []);
      setModel("");
      setGeneration("");
      setEngineType("");
    } else {
      setModels([]);
    }
  }, [brand]);

  // Update generations when model changes
  useEffect(() => {
    if (brand && model) {
      const key = `${brand}-${model}` as keyof typeof carDatabase.generations;
      setGenerations(carDatabase.generations[key] || []);
      setGeneration("");
      setEngineType("");
    } else {
      setGenerations([]);
    }
  }, [brand, model]);

  // Update engine types when generation changes
  useEffect(() => {
    if (brand && model && generation) {
      const key = `${brand}-${model}-${generation}`;
      // @ts-ignore - Dynamic key access might need type assertion depending on your setup
      setEngineTypes(carDatabase.engineTypes[key] || []);
      setEngineType("");
    } else {
      setEngineTypes([]);
    }
  }, [brand, model, generation]);

  const handleSearch = async () => {
    if (!brand || !model || !generation || !engineType) return;

    setIsSearching(true);
    await new Promise(resolve => setTimeout(resolve, 800));
    onSearch(brand, model, generation, engineType);
    setIsSearching(false);
  };

  const isComplete = brand && model && generation && engineType;

  // --- LOGIKA: Motorok szétválogatása ---
  
  // Segédfüggvény a név kinyerésére (mert lehet string vagy objektum is)
  const getEngineName = (option: string | EngineTypeEntry) => {
    return typeof option === "object" ? option.name : option;
  };

  const isDiesel = (name: string) => {
    if (name.includes("Hybrid") || name.includes("TFSI") || name.includes("Maybach")) return false;
    const dieselIndicators = ["TDI", "CDI", "d", "D-4D", "sd", "de", "h", "i-CTDi", "i-DTEC", "BlueTEC", "Turbodiesel", "dCi", "HDi", "CDTI", "Diesel", "TD", "D", "MultiJet", "JDTM", "JTD"];
    return dieselIndicators.some(indicator => {
      if (indicator === "d") {
        return /\d\.?\d*d\b/.test(name) || /\s+d\b/.test(name); 
      }
      return name.includes(indicator);
    });
  };

  const extractHp = (text: any): number => {
    if (typeof text === 'number') {
      return text > 20 ? text : 0;
    }
    if (!text) return 0;
    const str = String(text);
    
    // 1. Keresés hp / PS / LE mintával
    const hpMatch = str.match(/(\d+)\s*(?:hp|PS|LE)\b/i) || str.match(/\((\d+)\s*(?:hp\vert{}PS\vert{}LE)?\)/i) || str.match(/(\d+)\s*(?:hp|PS|LE)/i);
    if (hpMatch) {
      const val = parseInt(hpMatch[1], 10);
      if (val > 20) return val;
    }
    
    // 2. Ha sima szám vagy lóerő érték
    const pureNum = parseInt(str.replace(/[^\d]/g, ''), 10);
    if (!isNaN(pureNum) && pureNum >= 40 && pureNum <= 1500) {
      return pureNum;
    }
    return 0;
  };

  const getElementHp = (option: string | EngineTypeEntry): number => {
    const name = getEngineName(option);
    
    // 1. Ha az objektum közvetlenül tartalmazza a hp-t
    if (typeof option === "object" && option !== null && 'hp' in option) {
      const hpVal = extractHp((option as any).hp);
      if (hpVal > 0) return hpVal;
    }
    
    const directHp = extractHp(name);
    if (directHp > 0) return directHp;

    let variants: any[] = [];

    // 2. Pontos kulcs keresése
    if (brand && model && generation && name) {
      const exactKey = `${brand}-${model}-${generation}-${name}`;
      variants = (carDatabase.engineCodes as Record<string, any>)[exactKey];
    }

    // 3. Rugalmas keresés az engineCodes-ban (generációs eltérések áthidalására)
    if (!variants && brand && model && name) {
      const targetBrand = brand.toUpperCase();
      const targetModel = model.toUpperCase();
      const targetName = name.toUpperCase();

      for (const [k, v] of Object.entries(carDatabase.engineCodes || {})) {
        const upperK = k.toUpperCase();
        if (upperK.includes(targetBrand) && upperK.includes(targetModel) && upperK.endsWith(`-${targetName}`)) {
          variants = v;
          break;
        }
      }
    }

    if (Array.isArray(variants) && variants.length > 0) {
      const hpValues = variants.map((v: any) => {
        if (!v) return 0;
        if (typeof v === 'string' || typeof v === 'number') return extractHp(v);
        if (typeof v === 'object' && v && v.hp) return extractHp(v.hp);
        return 0;
      }).filter((val: number) => val > 0);

      if (hpValues.length > 0) {
        return Math.min(...hpValues); // A variánsok legkisebb lóereje alapján rendez
      }
    }

    return 9999; // Ha semmi sincs, a lista végére kerül
  };

  const sortByHpAscending = (list: (string | EngineTypeEntry)[]) => {
    return [...list].sort((a, b) => {
      const hpA = getElementHp(a);
      const hpB = getElementHp(b);
      return hpA - hpB;
    });
  };

  // Listák szűrése és növekvő sorrendbe rendezése lóerő alapján
  const petrolEngines = sortByHpAscending(engineTypes.filter(option => !isDiesel(getEngineName(option))));
  const dieselEngines = sortByHpAscending(engineTypes.filter(option => isDiesel(getEngineName(option))));

  return (
    <div id="search" className="w-full max-w-6xl mx-auto">
      <div className="bg-slate-900/70 backdrop-blur-2xl border border-white/10 rounded-2xl p-6 md:p-8 shadow-2xl text-white">
      <div className="text-center mb-6">
          <h2 className="text-lg font-semibold text-white mb-1">
            Vehicle Identification
          </h2>
          <p className="text-sm text-slate-300">
            Select your vehicle specifications to access its DNA profile
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <SelectField
            label="Brand"
            value={brand}
            onChange={setBrand}
            options={carDatabase.brands}
            placeholder="Select Brand"
          />
          <SelectField
            label="Model"
            value={model}
            onChange={setModel}
            options={models}
            placeholder="Select Model"
            disabled={!brand}
          />
          <SelectField
            label="Generation"
            value={generation}
            onChange={setGeneration}
            options={generations}
            placeholder="Select Generation"
            disabled={!model}
          />
          
          {/* --- ENGINE TYPE SELECTOR --- */}
          <div className="space-y-2">
          <label className="text-xs font-medium text-slate-300 uppercase tracking-wider">
              Engine Type
            </label>
            <div className="relative">
            <select
                value={engineType}
                onChange={(e) => setEngineType(e.target.value)}
                disabled={!generation}
                className={cn(
                  "w-full h-12 px-4 pr-10 rounded-lg appearance-none",
                  "bg-slate-950/80 border border-white/20",
                  "text-white font-medium",
                  "focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary",
                  "transition-all duration-200",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                  !engineType && "text-slate-400"
                )}
              >
                <option value="" className="bg-slate-900 text-slate-400">Select Engine</option>
                
                {petrolEngines.length > 0 && (
                  <optgroup label="⛽ Petrol" className="bg-slate-900 text-slate-300">
                    {petrolEngines.map((option) => {
                      const name = getEngineName(option);
                      return (
                        <option key={name} value={name} className="bg-slate-900 text-white">
                          {name}
                        </option>
                      );
                    })}
                  </optgroup>
                )}

                {dieselEngines.length > 0 && (
                  <optgroup label="🛢️ Diesel" className="bg-slate-900 text-slate-300">
                    {dieselEngines.map((option) => {
                      const name = getEngineName(option);
                      return (
                        <option key={name} value={name} className="bg-slate-900 text-white">
                          {name}
                        </option>
                      );
                    })}
                  </optgroup>
                )}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <Button
            size="lg"
            onClick={handleSearch}
            disabled={!isComplete || isSearching}
            className={cn(
              "min-w-[200px] gap-2",
              !isComplete && "opacity-50"
            )}
          >
            {isSearching ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                Search DNA Profile
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder: string;
  disabled?: boolean;
}

function SelectField({ label, value, onChange, options, placeholder, disabled }: SelectFieldProps) {
  return (
    <div className="space-y-2">
      <label className="text-xs font-medium text-slate-300 uppercase tracking-wider">
        {label}
      </label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={cn(
            "w-full h-12 px-4 pr-10 rounded-lg appearance-none",
            "bg-slate-950/80 border border-white/20",
            "text-white font-medium",
            "focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary",
            "transition-all duration-200",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            !value && "text-slate-400"
          )}
        >
          <option value="" className="bg-slate-900 text-slate-400">{placeholder}</option>
          {options.map((option) => (
            <option key={option} value={option} className="bg-slate-900 text-white">
              {option}
            </option>
          ))}
        </select>
        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
      </div>
    </div>
  );
}