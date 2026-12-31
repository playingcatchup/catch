import numpy as np, sounddevice as sd
found = [i for i, d in enumerate(sd.query_devices()) if d['max_input_channels'] > 0]
print('inputs', found)
if found:
    rate = int(sd.query_devices(found[0])['default_samplerate'])
    sound = sd.rec(int(20 * rate), samplerate=rate, channels=1, device=found[0]); sd.wait()
    level = [float(np.sqrt(np.mean(sound[i:i + rate // 2] ** 2))) for i in range(0, len(sound), rate // 2)]
    print('heard, each half second:', ' '.join(f'{x:.3f}' for x in level))
