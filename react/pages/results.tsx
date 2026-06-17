import { useEffect, useRef, useState } from "react";
import { DefaultPage } from "../components/default_templates.tsx";
import ResultsPlots from "../components/results_plots.tsx";
import ResultsTable from "../components/results_table.tsx";
import { Data } from "@shared/results.ts";
import * as Plot from "@observablehq/plot";

export default function Results() {
  const [data, setData] = useState<Data[]>([]);
  const [dataAcc, setAccData] = useState<Data[]>([]);
  const dataElement = useRef<HTMLDivElement>(null);
  const dataAccElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function fetchData() {
      const resultsDataRes = await fetch("/api/results-data");
      const resultsData = await resultsDataRes.json();
      setData(resultsData);

      const resultsDataAccRes = await fetch("/api/results-acc-data");
      const resultsDataAcc = await resultsDataAccRes.json();
      setAccData(resultsDataAcc);
    }

    fetchData();
  }, []);

  useEffect(() => {
    if (!dataElement.current || !dataAccElement.current) return;

    const resultsPlot = Plot.plot({
      x: { label: "Duration in Seconds" },
      y: {
        padding: 0,
        label: "Model Name",
        domain: ["HGNNF", "FastQHGNN", "AllSet", "QHGNN"],
      },
      fy: { label: "Seed" },
      color: {
        legend: true,
        range: ["#c879ff", "#A572F6", "#826aed", "#ffb7ff"],
      },
      marginLeft: 80,
      marginRight: 40,
      marks: [
        Plot.barX(data, {
          fy: "seed",
          y: "model_name",
          x: "duration",
          fill: "model_name",
        }),
      ],
    });

    /*
    const averaged = Object.entries(
      data.reduce<Record<string, { sum: number; count: number }>>((acc, d) => {
        if (!acc[d.model_name]) acc[d.model_name] = { sum: 0, count: 0 };
        acc[d.model_name].sum += d.duration;
        acc[d.model_name].count += 1;
        return acc;
      }, {}),
    ).map(([model_name, { sum, count }]) => ({
      model_name,
      duration: sum / count,
    }));

    const resultsPlot = Plot.plot({
      x: { label: "Avg Duration (seconds)" },
      y: { label: "Model", domain: ["HGNNF", "FastQHGNN", "AllSet", "QHGNN"] },
      color: {
        legend: true,
        range: ["#c879ff", "#A572F6", "#826aed", "#ffb7ff"],
      },

      marginLeft: 90,
      marks: [
        Plot.barX(averaged, {
          y: "model_name",
          x: "duration",
          fill: "model_name",
        }),
        Plot.text(averaged, {
          y: "model_name",
          x: "duration",
          text: (d: { duration: number }) => `${d.duration.toFixed(1)}s`,
          dy: 0,
          dx: -15,
        }),
      ],
    });
    */

    const resultsAccPlot = Plot.plot({
      x: { label: "Test Accuracy in %" },
      y: {
        label: "Model Name",
        domain: ["HGNNF", "FastQHGNN", "AllSet", "QHGNN"],
      },
      fy: { label: "Seed" },
      color: {
        legend: true,
        range: ["#c879ff", "#A572F6", "#826aed", "#ffb7ff"],
      },
      marginLeft: 80,
      marginRight: 40,
      marks: [
        Plot.barX(dataAcc, {
          fy: "seed",
          y: "model_name",
          x: "test_acc",
          fill: "model_name",
        }),
      ],
    });

    /*
    const averagedAcc = Object.entries(
      dataAcc.reduce<Record<string, { sum: number; count: number }>>(
        (acc, d) => {
          if (!acc[d.model_name]) acc[d.model_name] = { sum: 0, count: 0 };
          acc[d.model_name].sum += d.test_acc;
          acc[d.model_name].count += 1;
          return acc;
        },
        {},
      ),
    ).map(([model_name, { sum, count }]) => ({
      model_name,
      test_acc: sum / count,
    }));

    const resultsAccPlot = Plot.plot({
      x: { label: "Test Accuracy in %" },
      y: {
        label: "Model Name",
        domain: ["HGNNF", "FastQHGNN", "AllSet", "QHGNN"],
      },
      fy: { label: "Seed" },
      color: {
        legend: true,
        range: ["#c879ff", "#A572F6", "#826aed", "#ffb7ff"],
      },
      marginLeft: 80,
      marginRight: 40,
      marks: [
        Plot.barX(averagedAcc, {
          fy: "seed",
          y: "model_name",
          x: "test_acc",
          fill: "model_name",
        }),

        Plot.text(averagedAcc, {
          y: "model_name",
          x: "test_acc",
          text: (d: { test_acc: number }) => `${d.test_acc.toFixed(1)}s`,
          dy: 0,
          dx: -15,
        }),
      ],
    });
    */

    dataElement.current.append(resultsPlot);
    dataAccElement.current.append(resultsAccPlot);

    return () => {
      resultsPlot.remove();
      resultsAccPlot.remove();
    };
  }, [data, dataAcc]);

  return (
    <DefaultPage
      title="Results Page"
      width="w-3/4"
      content={
        <>
          <div className="flex flex-row gap-4">
            <div ref={dataElement} />
            <div ref={dataAccElement} />
          </div>
          <div className="divider">Data</div>
          <ResultsTable />
        </>
      }
    />
  );
}
