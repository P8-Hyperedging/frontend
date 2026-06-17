import * as z from "zod";

export const Data = z.object({
  seed: z.coerce.number(),
  duration: z.coerce.number(),
  model_name: z.string(),
});

export type Data = z.infer<typeof Data>;

export const DataAcc = z.object({
  seed: z.coerce.number(),
  test_acc: z.coerce.number(),
  model_name: z.string(),
});

export type DataAcc = z.infer<typeof DataAcc>;
