import { createContext, useContext } from 'react';

// Shared measurement unit. Defaults to metres outside a provider.
export const UnitsContext = createContext({ unit: 'metric', setUnit: () => {} });
export const useUnits = () => useContext(UnitsContext);
