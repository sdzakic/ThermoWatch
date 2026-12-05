import {
    isBoilerStateRunning,
    parsePumpValue,
    parseRawValue,
    parseSensorValue,
} from "../../shared/types/history";
import type { StatusParam } from "../../shared/types/status";

/** Current boiler values for the live view. `null` = missing or sensor not connected. */
export interface BoilerStatusView {
    boilerTemp: number | null;
    flueGasTemp: number | null;
    bufferTopTemp: number | null;
    bufferBottomTemp: number | null;
    radiatorSupplyTemp: number | null;
    radiatorReturnTemp: number | null;
    roomTemp: number | null;
    roomTempSetting: number | null;
    roomTempCorrection: number | null;
    fanSpeed: number | null;
    oxygenLevel: number | null;
    /** Raw B_STATE value, e.g. "GLW2" */
    boilerState: string | null;
    isBoilerRunning: boolean;
    isPump1Running: boolean;
    isPump2Running: boolean;
}

export function parseBoilerStatus(params: Partial<Record<string, StatusParam | undefined>>): BoilerStatusView {
    const boilerState = parseRawValue(params.B_STATE);
    return {
        boilerTemp: parseSensorValue(params.B_Tk1),
        flueGasTemp: parseSensorValue(params.B_Tlo1),
        bufferTopTemp: parseSensorValue(params.B_Tak1_1),
        bufferBottomTemp: parseSensorValue(params.B_Tak2_1),
        radiatorSupplyTemp: parseSensorValue(params.C1B_Tpol1),
        radiatorReturnTemp: parseSensorValue(params.B_Tptv1),
        roomTemp: parseSensorValue(params.C1B_Tsob1),
        roomTempSetting: parseSensorValue(params.C1B_Tsob),
        roomTempCorrection: parseSensorValue(params.C1B_kor),
        fanSpeed: parseSensorValue(params.B_fan),
        oxygenLevel: parseSensorValue(params.B_Oxy1),
        boilerState,
        isBoilerRunning: isBoilerStateRunning(boilerState),
        isPump1Running: parsePumpValue(params.B_P1) === 1,
        isPump2Running: parsePumpValue(params.B_P2) === 1,
    };
}
