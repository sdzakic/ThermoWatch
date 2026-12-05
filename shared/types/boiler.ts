import { InstallationStatusResponse } from "./status";

export interface BoilerData {
    statusData: InstallationStatusResponse;
    installationId: number;
    fromCache: boolean;
}
