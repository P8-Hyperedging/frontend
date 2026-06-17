import { JsonResponse, NoConnectionResponse } from "../responses.ts";
import { Data, DataAcc } from "@shared/results.ts";
import { get_client } from "./database_service.ts";
import { Parameter, SelectParameter } from "@shared/input_types.ts";
import { Logger } from "@deno-library/logger";
import {
  BoxPlotData,
  HyperParameterPoint,
  HyperParameterRow,
  HyperParameterSeries,
  ModelOutput,
} from "@shared/model_output.ts";

const logger = new Logger();

export async function get_model_outputs(): Promise<Response> {
  const client = await get_client();

  const result = await client?.queryObject<ModelOutput>(
    `
      SELECT * FROM model_output;
    `,
  );
  const model_outputs = result.rows;

  if (!model_outputs) {
    // litteraly no model outputs
    return JsonResponse(null);
  }

  return JsonResponse(model_outputs);
}

export async function get_parameters(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const model_name = url.searchParams.get("model_name");
  try {
    const response = await fetch(
      `${Deno.env.get("BASEMENT_PC_IP")}/params/${model_name}`,
    );

    if (!response.ok) {
      return NoConnectionResponse("Could not get paramters");
    }
    const responseText = await response.text();
    const body = JSON.parse(responseText) as Parameter[];
    return JsonResponse(body);
  } catch (err) {
    logger.warn("Could not get paramters", err);
    return NoConnectionResponse("Could not get paramters");
  }
}

export async function get_model_names(): Promise<Response> {
  try {
    const response = await fetch(`${Deno.env.get("BASEMENT_PC_IP")}/models`);
    const responseText = await response.text();
    const model_names = JSON.parse(responseText) as SelectParameter;

    return JsonResponse(model_names);
  } catch (err) {
    logger.warn("Could not get model names", err);
    return NoConnectionResponse("Could not get model names");
  }
}

export async function get_box_plot_data(): Promise<Response> {
  try {
    const client = await get_client();
    if (!client) return NoConnectionResponse("Failed to connect to postgress");

    const result = await client.queryObject<BoxPlotData>(
      `
      SELECT model_name, valid_acc FROM model_output ORDER BY model_name ASC;
      `,
    );

    const box_plot_data = result.rows.map((row) => BoxPlotData.parse(row));

    return JsonResponse(box_plot_data);
  } catch (err) {
    logger.warn("Could not get box plot data", err);
    return NoConnectionResponse("Could not get box plot data");
  }
}

export async function get_hyperparameter_tuning_data(): Promise<Response> {
  try {
    const client = await get_client();

    const result = await client.queryObject<HyperParameterRow>(
      `
      SELECT 'Hidden Layer Size' AS parameter, parameters ->> 'Hidden Layer Size' AS value, AVG(valid_acc) AS avg_valid_acc
      FROM model_output WHERE model_name = 'QHGNN_v2'
      GROUP BY parameters ->> 'Hidden Layer Size'

      UNION ALL

      SELECT 'Learning Rate', parameters ->> 'Learning Rate', AVG(valid_acc)
      FROM model_output WHERE model_name = 'QHGNN_v2'
      GROUP BY parameters ->> 'Learning Rate'

      UNION ALL

      SELECT 'Weight Decay', parameters ->> 'Weight Decay', AVG(valid_acc)
      FROM model_output WHERE model_name = 'QHGNN_v2'
      GROUP BY parameters ->> 'Weight Decay'

      UNION ALL

      SELECT 'Epochs', parameters ->> 'Epochs', AVG(valid_acc)
      FROM model_output WHERE model_name = 'QHGNN_v2'
      GROUP BY parameters ->> 'Epochs';
      `,
    );

    const seriesMap = new Map<string, HyperParameterPoint[]>();

    for (const row of result.rows.map((row) => HyperParameterRow.parse(row))) {
      if (!seriesMap.has(row.parameter)) seriesMap.set(row.parameter, []);
      seriesMap.get(row.parameter)!.push({
        value: row.value,
        avg_valid_acc: row.avg_valid_acc,
      });
    }

    const series: HyperParameterSeries[] = Array.from(seriesMap.entries()).map(
      ([parameter_name, data]) => ({
        parameter_name,
        data: data.sort((a, b) => a.value - b.value),
      }),
    );

    return JsonResponse(series);
  } catch (err) {
    logger.warn("Could not get hyperparameter tuning data", err);
    return NoConnectionResponse("Could not get hyperparameter tuning data");
  }
}

export async function outputMetricsToDb(output: ModelOutput) {
  // Check if output exists and is an error response
  if (!output || (typeof output === "object" && "error" in output)) {
    console.log(`Training failed: ${output?.error || "Unknown error"}`);
    return;
  }

  console.log(`Inserting model output for job ${output.job_id}`);
  const client = await get_client();
  await client.queryObject(
    `
    INSERT INTO model_output
    (job_id, seed,
     train_acc, valid_acc, test_acc, parameters, model_name)
    VALUES ($1,$2,$3,$4,$5,$6,$7)
  `,
    [
      output.job_id,
      output.seed,
      output.train_acc,
      output.valid_acc,
      output.test_acc,
      output.parameters,
      output.model_name,
    ],
  );
  console.log(`Successfully inserted model output for job ${output.job_id}`);
}

export async function resultsSpeedData() {
  const client = await get_client();
  const results = await client?.queryObject(
    `
WITH renamed AS (
  SELECT
    seed,
    duration,
    CASE 
      WHEN duration < 50 AND model_name = 'qhgnn' THEN 'FastQHGNN'
      ELSE model_name
    END AS model_name
  FROM jobs
  WHERE seed >= 2000 AND seed <= 2009
)
SELECT
  seed,
  model_name,
  AVG(duration) as duration
FROM renamed
GROUP BY model_name, seed;
    `,
  );

  const resultsParsed = results?.rows
    .map((row) => Data.parse(row))
    .map((parsed) => {
      switch (parsed.model_name) {
        case "moonlab":
          parsed.model_name = "HGNNF";
          break;
        case "allset":
          parsed.model_name = "AllSet";
          break;
        case "qhgnn":
          parsed.model_name = "QHGNN";
          break;
        default:
          return parsed;
      }
      return parsed;
    });

  return JsonResponse(resultsParsed);
}

export async function resultsAccData() {
  const client = await get_client();
  const results = await client?.queryObject(
    `
WITH renamed AS (
  SELECT
    jobs.seed,
    duration,
    model_output.test_acc,
    CASE 
      WHEN duration < 50 AND jobs.model_name = 'qhgnn' THEN 'FastQHGNN'
      ELSE jobs.model_name
    END AS model_name
  FROM jobs
  LEFT JOIN model_output ON jobs.id = model_output.job_id
  WHERE jobs.seed >= 2000 AND jobs.seed <= 2009
)
SELECT
  seed,
  model_name,
  avg(test_acc) AS test_acc
FROM renamed
GROUP BY model_name, seed, test_acc
ORDER BY model_name DESC;
    `,
  );

  const resultsParsed = results?.rows
    .map((row) => DataAcc.parse(row))
    .map((parsed) => {
      switch (parsed.model_name) {
        case "moonlab":
          parsed.model_name = "HGNNF";
          break;
        case "allset":
          parsed.model_name = "AllSet";
          break;
        case "qhgnn":
          parsed.model_name = "QHGNN";
          break;
        default:
          return parsed;
      }
      return parsed;
    });
  console.log("result", resultsParsed);

  return JsonResponse(resultsParsed);
}
