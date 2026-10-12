import { useState, useMemo, useEffect, useRef } from "react";
import { Search, Loader2, ChevronRight, AlertCircle, X, Car, Zap, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { carDatabase } from "@/data/carDatabase";
import { cn } from "@/lib/utils";

// =============================================================================
// HELPER: LOGO
// =============================================================================
const BrandLogo = ({ brand }: { brand: string }) => {
  const [error, setError] = useState(false);
  const fileName = brand.toLowerCase().replace(/\s+/g, '-') + ".png";
  const imagePath = `/logos/${fileName}`; 

  if (error) {
    return (
      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center border border-slate-200 shadow-sm">
        <Car className="w-8 h-8 text-slate-400" />
      </div>
    );
  }

  return (
    <img 
      src={imagePath} 
      alt={brand} 
      onError={() => setError(true)}
      className="w-16 h-16 object-contain transition-transform hover:scale-105 duration-300" 
    />
  );
};

// =============================================================================
// TYPES
// =============================================================================
interface QuickSearchProps {
  onEngineCodeFound: (brand: string, model: string, generation: string, engineType: string, engineCode: string, profileId?: string) => void;
  onSelectVehicleConfig?: (brand: string, model: string, generation: string, engineType: string) => void;
}

interface MatchResult {
  brand: string;
  model: string;
  generation: string;
  engineType: string;
  code: string;
  profileId?: string;
  hp?: string;      
  torque?: string;  
  searchString: string;
  score: number;
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================
export function QuickSearch({ onEngineCodeFound, onSelectVehicleConfig }: QuickSearchProps) {
  const [searchValue, setSearchValue] = useState("");
  const [suggestions, setSuggestions] = useState<MatchResult[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showSmartSelector, setShowSmartSelector] = useState(false);
  const [foundMatches, setFoundMatches] = useState<MatchResult[]>([]);
  
  const allowedBrands = ["AUDI", "BMW", "MERCEDES", "MERCEDES-BENZ"];

  // --- ADATBÁZIS ELŐKÉSZÍTÉSE ---
  const flatDb = useMemo(() => {
    const list: MatchResult[] = [];
    if (carDatabase && carDatabase.engineCodes) {
      Object.entries(carDatabase.engineCodes).forEach(([key, variants]) => {
        const parts = key.split('-');
        if (parts.length < 3) return;

        const brand = parts[0];
        if (!allowedBrands.includes(brand.toUpperCase())) return; // Csak Audi, BMW, Mercedes

        const model = parts[1]; 
        
        const genAndType = parts.slice(2).join('-');
        const lastDash = genAndType.lastIndexOf('-');
        
        let generation = "Unknown";
        let engineType = genAndType;

        if (lastDash !== -1) {
             generation = genAndType.substring(0, lastDash);
             engineType = genAndType.substring(lastDash + 1);
        }

        if (Array.isArray(variants)) {
          variants.forEach((v: any) => {
            const fullString = (key + " " + brand + " " + model + " " + generation + " " + engineType + " " + v.code).toUpperCase();
            list.push({
              brand,
              model,
              generation,
              engineType,
              code: v.code,
              hp: v.hp,         
              torque: v.torque, 
              profileId: v.profileId,
              searchString: fullString,
              score: 0
            });
          });
        }
      });
    }
    return list;
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [wrapperRef]);

  const updateSearch = (value: string) => {
    setSearchValue(value);
    setError(null);
    const normalizedSearch = value.replace(/\s+/g, '').toUpperCase();

    if (normalizedSearch.length >= 1) {
      const filtered = flatDb.filter(item => {
        if (!allowedBrands.includes(item.brand.toUpperCase())) {
          return false;
        }

        const normCode = item.code ? item.code.replace(/\s+/g, '').toUpperCase() : "";
        const normModel = (item.brand + item.model).replace(/\s+/g, '').toUpperCase();
        
        return normCode.includes(normalizedSearch) || normModel.includes(normalizedSearch);
      });

      const unique = Array.from(new Map(filtered.map(m => [m.code + m.model + m.engineType, m])).values());
      
      setSuggestions(unique.slice(0, 50));
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (match: MatchResult) => {
    setSearchValue(match.code);
    setShowSuggestions(false);
    
    const configKey = `${match.brand}-${match.model}-${match.generation}-${match.engineType}`;
    const variants = carDatabase.engineCodes[configKey] || [];
    
    const sameCodeVariants = variants.filter((v: any) => {
      const vCode = typeof v === "string" ? v : (v.code || v.engineCode);
      return vCode && vCode.toUpperCase() === match.code.toUpperCase();
    });

    if (sameCodeVariants.length > 1 && onSelectVehicleConfig) {
      onSelectVehicleConfig(match.brand, match.model, match.generation, match.engineType);
    } else {
      onEngineCodeFound(match.brand, match.model, match.generation, match.engineType, match.code, match.profileId);
    }
  };

  // --- KERSÉS GOMB / ENTER KEZELÉSE ---
  const handleSearch = (overrideValue?: string) => {
    const rawTerm = (overrideValue || searchValue).trim().toUpperCase();
    if (!rawTerm) return;

    setIsSearching(true);
    setError(null);
    setFoundMatches([]);
    setShowSmartSelector(false);

    const matches = flatDb.filter(i => {
      const normCode = i.code ? i.code.replace(/\s+/g, '').toUpperCase() : "";
      const normModel = (i.brand + i.model).replace(/\s+/g, '').toUpperCase();
      return normCode === rawTerm || normModel.includes(rawTerm);
    });

    if (matches.length === 0) {
      setError(`Code or model "${rawTerm}" not found.`);
    } else if (matches.length === 1) {
      const m = matches[0];
      const configKey = `${m.brand}-${m.model}-${m.generation}-${m.engineType}`;
      const variants = carDatabase.engineCodes[configKey] || [];
      
      const sameCodeVariants = variants.filter((v: any) => {
        const vCode = typeof v === "string" ? v : (v.code || v.engineCode);
        return vCode && vCode.toUpperCase() === m.code.toUpperCase();
      });

      if (sameCodeVariants.length > 1 && onSelectVehicleConfig) {
        onSelectVehicleConfig(m.brand, m.model, m.generation, m.engineType);
      } else {
        onEngineCodeFound(m.brand, m.model, m.generation, m.engineType, m.code, m.profileId);
      }
    } else {
      setFoundMatches(matches);
      setShowSmartSelector(true);
    }
    setIsSearching(false);
  };

  return (
    <>
      <div className="w-full max-w-2xl mx-auto mb-8 relative z-50" ref={wrapperRef}>
        <div className="bg-slate-900/70 backdrop-blur-2xl border border-white/10 rounded-2xl p-4 md:p-6 relative overflow-visible transition-all shadow-2xl text-white">
          
        <div className="flex items-center justify-center gap-2 mb-4">
            <Search className="w-5 h-5 text-primary" />
            <h3 className="text-lg font-semibold text-white">Quick Search</h3>
          </div>
          
          <div className="flex gap-2 relative z-[100]">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchValue}
                onChange={(e) => updateSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                onFocus={() => updateSearch(searchValue)}
                placeholder="Type engine code (e.g. B58, CAPA...)"
                className="w-full h-12 px-4 rounded-lg bg-slate-950/80 border border-white/20 text-white focus:ring-2 focus:ring-primary/50 uppercase font-mono placeholder:text-slate-400"
                maxLength={20}
              />
              
              {/* LEGÖRDÜLŐ LISTA */}
              {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-xl shadow-2xl z-[999] overflow-hidden max-h-[350px] overflow-y-auto custom-scrollbar text-white">
                      {suggestions.map((s, i) => (
                          <button 
                            key={i} 
                            onClick={() => selectSuggestion(s)} 
                            className="w-full text-left p-4 hover:bg-white/5 border-b border-white/5 last:border-0 flex items-center justify-between group transition-colors"
                          >
                              <div className="flex flex-col">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="font-bold font-mono text-teal-300 bg-teal-500/20 border border-teal-500/30 px-2 py-0.5 rounded text-sm shadow-sm">
                                    {s.code}
                                  </span>
                                  <span className="font-bold text-white">{s.brand} {s.model}</span>
                                </div>
                                <div className="text-xs text-slate-400 flex items-center gap-2">
                                    <span className="bg-slate-800 px-1.5 py-0.5 rounded">{s.generation}</span>
                                    <span>•</span>
                                    <span>{s.engineType}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-4">
                                  {(s.hp || s.torque) && (
                                    <div className="text-right hidden sm:block">
                                        {s.hp && (
                                            <div className="flex items-center gap-1 justify-end text-xs font-bold text-slate-400">
                                                {s.hp} <Zap className="w-3 h-3 text-yellow-500" />
                                            </div>
                                        )}
                                        {s.torque && (
                                            <div className="flex items-center gap-1 justify-end text-xs font-bold text-slate-400">
                                                {s.torque} <Gauge className="w-3 h-3 text-blue-500" />
                                            </div>
                                        )}
                                    </div>
                                  )}
                                  <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-primary transition-transform group-hover:translate-x-1" />
                              </div>
                          </button>
                      ))}
                  </div>
              )}
            </div>

            <Button onClick={() => handleSearch()} disabled={isSearching || !searchValue.trim()} className="h-12 px-6">
              {isSearching ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            </Button>
          </div>

          {error && <div className="mt-3 flex items-center justify-center gap-2 text-sm text-destructive"><AlertCircle className="w-4 h-4" /><span>{error}</span></div>}
        </div>
      </div>

      {showSmartSelector && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in duration-300">
           <div className="bg-slate-900 w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl relative border border-white/10 overflow-hidden text-white">
              <div className="p-6 border-b border-white/10 bg-slate-950/40">
                <button onClick={() => setShowSmartSelector(false)} className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors text-slate-400 hover:text-white">
                    <X className="w-6 h-6"/>
                </button>
                <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-yellow-500/20 text-yellow-500 rounded-full flex items-center justify-center mb-4 shadow-sm border border-yellow-500/30">
                        <AlertCircle className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-bold text-white">Match Found</h3>
                    <p className="text-slate-400 mt-2 max-w-md">
                        Please confirm the exact variant for <strong>{foundMatches[0]?.brand} {foundMatches[0]?.model}</strong>.
                    </p>
                </div>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-3">
                    {foundMatches.map((m, i) => (
                        <button 
                        key={i} 
                        onClick={() => { 
                          setShowSmartSelector(false); 
                          if (onSelectVehicleConfig) {
                            onSelectVehicleConfig(m.brand, m.model, m.generation, m.engineType);
                          } else {
                            onEngineCodeFound(m.brand, m.model, m.generation, m.engineType, m.code, m.profileId); 
                          } 
                        }}
                        className="w-full text-left p-4 rounded-xl border border-white/10 bg-slate-950/60 hover:border-primary hover:bg-primary/5 hover:shadow-md transition-all flex items-center justify-between group"
                    >
                            <div className="flex items-center gap-5">
                                <div className="shrink-0"><BrandLogo brand={m.brand} /></div>
                                <div>
                                    <div className="font-bold text-lg flex items-center gap-2 text-white">
                                        {m.model} 
                                        <span className="px-2 py-0.5 rounded text-sm bg-primary/10 text-primary font-medium">{m.engineType}</span>
                                    </div>
                                    <div className="text-sm text-slate-400 mt-1 flex items-center gap-2">
                                        <span className="font-mono font-bold text-teal-300 bg-teal-500/20 border border-teal-500/30 px-2 py-0.5 rounded text-sm">
                                          {m.code}
                                        </span>
                                        {m.hp && <span className="text-slate-400">• {m.hp}</span>}
                                        <span className="text-slate-400">• {m.generation}</span>
                                    </div>
                                </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-primary transition-transform group-hover:translate-x-1" />
                        </button>
                    ))}
              </div>
           </div>
        </div>
      )}
    </>
  );
}