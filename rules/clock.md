# CLOCK • Animation duration and compensating holds

Compare the ordered (pose ID, hold in integer milliseconds) pairs from each export against the authored cue list. Count repeated poses as separate visits. Accumulate end times from zero and inspect the first divergent interval. Intervals include their start and exclude their end.

If the target is 80,120,100 and the mask uses 100,100,100, both loops last 300 ms. At t=80 the target has already advanced and the mask has 20 ms left. A total-duration test would miss this. Restore both schedules from the cue list, keeping intentional repeated holds. Equal metadata cannot establish playback fidelity. Check the engine separately for tick rounding, paused updates and event sampling.
