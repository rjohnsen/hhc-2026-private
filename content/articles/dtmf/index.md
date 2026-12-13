+++
title = 'DTMF'
date = 2026-11-27T13:39:30+01:00
draft = false
weight = 9
description = 'Recovering DTMF tones from a noisy audio recording using ChatGPT and spectral analysis.'
summary = 'An investigation into how ChatGPT can be used to identify and decode DTMF tones embedded in a noisy train station recording.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Shifty McShuffles](/characters/dtmf-shiftymcshuffles.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 1/5 | Shifty McShuffles on the Castle Approach has a noisy train station recording and a hunch there's a PIN hiding in it. Find the eight digits and enter them in your badge. |

## NPC mission statement

> Step right up, step right up! Shifty McShuffles, and have I got a game for you.
>
> The pot: one recording from the train station, platform noise and all. I've slipped a copy into your badge, no charge. This time. Somewhere under the racket, our dear Angel Candysalt dialed her bank.
>
> Eight little beeps, friend. Too quiet for any ear to catch. Bring me those eight digits, strictly as a... security demonstration.
>
> Luck's on your side, I can feel it. Mine's on my side too, but that's a separate arrangement.
>
> Oh, and a trade secret for that recording, friend, on the house: stop listening.
>
> Ears lie. Pictures don't.

## Solution

### Initial observations

For this particular challenge, I decided to take a slightly different approach. Rather than firing up Audacity or writing my own Python script to analyse the recording, I wanted to see whether ChatGPT could solve the challenge on my behalf.

The file provided by Shifty McShuffles was a WAV audio recording named [train_station.wav](https://www.holidayhackchallenge.com/2026/assets/train_station.wav).

Based on the mission statement, I suspected that we were dealing with Dual-Tone Multi-Frequency (DTMF) signaling. DTMF is the signaling mechanism traditionally used by telephone keypads, where pressing a key generates two simultaneous tones at predefined frequencies.

The interesting aspect of this challenge is that the tones are concealed within the ambient noise of a train station. However, just because we cannot distinguish a signal from its surrounding noise by listening to it does not necessarily mean that the signal cannot be recovered.

### Investigation

#### Understanding DTMF

Each DTMF character is represented by a combination of two frequencies. One frequency is selected from a low-frequency group, while the other is selected from a high-frequency group.

The relationship between the frequencies and their corresponding characters is illustrated in the following table.

| Frequency | 1209 Hz | 1336 Hz | 1477 Hz | 1633 Hz |
| --------- | ------- | ------- | ------- | ------- |
| 697 Hz | 1 | 2 | 3 | A |
| 770 Hz | 4 | 5 | 6 | B |
| 852 Hz | 7 | 8 | 9 | C |
| 941 Hz | * | 0 | # | D |

For instance, if we observe two simultaneous tones at 770 Hz and 1209 Hz, we can deduce that the corresponding character is `4`.

Consequently, we do not need to be able to hear the individual tones. We merely need to establish which frequencies are present at any given point in time.

#### Using ChatGPT to analyse the recording

I uploaded the WAV file to ChatGPT and asked the following rather straightforward question (translated from Norwegian):

> There are some DTMF tones in this file. Can you find them for me?

I deliberately kept the prompt simple. I did not provide ChatGPT with a script, the expected frequency combinations, the location of the tones within the recording or the solution to the challenge.

ChatGPT returned an eight-digit sequence and reported that the recording had a duration of approximately 98.4 seconds, with the relevant DTMF tones located between approximately 62 and 66 seconds.

It also provided the following breakdown of the identified frequency combinations.

| Sequence | Low frequency | High frequency | Digit |
| -------- | ------------- | -------------- | ----- |
| 1 | 770 Hz | 1209 Hz | 4 |
| 2 | 697 Hz | 1209 Hz | 1 |
| 3 | 770 Hz | 1477 Hz | 6 |
| 4 | 770 Hz | 1477 Hz | 6 |
| 5 | 697 Hz | 1336 Hz | 2 |
| 6 | 852 Hz | 1336 Hz | 8 |
| 7 | 852 Hz | 1477 Hz | 9 |
| 8 | 941 Hz | 1336 Hz | 0 |

So far, so good. However, being presented with an answer by an AI does not necessarily constitute evidence that the answer is correct. I wanted to see the underlying signal.

#### Visualizing the recording

There was also something interesting about the last part of Shifty McShuffles' mission statement.

> Stop listening.
>
> Ears lie. Pictures don't.

This got me thinking about whether there was something within the recording that was intended to be visualised. I therefore asked ChatGPT to investigate this aspect of the challenge as well.

As it turns out, the hint points towards the use of a spectrogram.

A spectrogram is a visual representation of the frequency content of a signal over time. Unlike a traditional audio waveform, which illustrates the amplitude of a signal over time, a spectrogram allows us to investigate which frequencies are present and when they occur.

This is particularly useful when investigating DTMF signaling, as each character should manifest itself as two horizontal lines appearing simultaneously in the spectrogram.

ChatGPT generated the following spectrogram of the recording.

![Spectrogram of the train station recording](/images/dtmf-spec.png)

Having already identified the approximate location of the DTMF tones, ChatGPT proceeded to generate another spectrogram, this time focusing on the interval between 60 and 69 seconds and enhancing the visibility of the frequency components relative to the surrounding noise.

![Spectrogram highlighting the eight DTMF frequency pairs](/images/dtmf-spectrogram.png)

Now, this is rather interesting.

Despite the considerable amount of noise in the recording, we can clearly distinguish eight pairs of horizontal lines. Notice how each pair consists of one frequency from the low-frequency group and another from the high-frequency group.

By reading the spectrogram from left to right and correlating the observed frequencies with the DTMF table presented earlier, we arrive at the same sequence of digits that ChatGPT initially provided.

Also worth noting is the occurrence of two consecutive pairs at 770 Hz and 1477 Hz. These are two distinct tones representing the digit `6`, rather than a single prolonged tone.

#### A closer look at the analysis technique

The analysis technique described by ChatGPT was based on the Short-Time Fourier Transform (STFT), implemented using Python and SciPy.

The underlying principle of STFT is to divide a signal into smaller, typically overlapping segments and calculate the frequency content of each segment independently. This allows us to determine not only which frequencies are present in a recording, but also when they occur.

This distinction is important. Performing a Fourier Transform on the entire recording could reveal the presence of DTMF frequencies, but it would not necessarily tell us in which order the corresponding digits were entered.

The reported analysis parameters included:

| Parameter | Value |
| --------- | ----- |
| Analysis technique | Short-Time Fourier Transform (STFT) |
| Programming language | Python |
| Library | SciPy |
| FFT window size | 8192 samples |
| Region of interest | 60–69 seconds |
| Enhancement technique | Local spectral normalization |

Local spectral normalization helps emphasize frequency components that stand out relative to their surrounding spectral background. In this particular case, it makes the DTMF tones easier to distinguish from the ambient noise of the train station.

It is worth mentioning that I did not write or execute any Python code myself. Nor did I use Audacity, a dedicated DTMF decoder or any other external analysis tool. The entire investigation, including the generation of the spectrograms, was conducted through ChatGPT.

### Final result

The DTMF code is:

**41662890**

The recovered digits were entered into the badge and accepted as the correct solution.

What I find particularly interesting about this challenge is not necessarily the recovery of the DTMF tones themselves, but rather the fact that the challenge could be solved through two relatively simple interactions with ChatGPT.

The first interaction produced the answer, while the second produced the visual evidence supporting it.

There is an important distinction between the two. An AI-generated answer should not be confused with an independently established fact. In this case, the spectrogram provided inspectable evidence that could be correlated with the known DTMF frequency combinations, while the challenge itself ultimately confirmed that the recovered sequence was correct.

From a security perspective, this challenge also serves as a reminder that information concealed by ambient noise is not necessarily protected from disclosure. A signal that is difficult to distinguish by ear may still be readily identifiable through spectral analysis.

## Customer assessment

**Finding and impact.** A PIN embedded as DTMF tones in a noisy recording could be recovered through spectral analysis. ChatGPT proposed the digits, the spectrogram made the frequency pairs inspectable, and the badge accepted the sequence. The accepted badge validates this challenge answer; the spectrogram explains why it is credible.

**Recommendation.** Treat audio recordings and voicemail as possible credential stores. Avoid transmitting reusable PINs in DTMF over channels that may be recorded, rotate exposed codes and use short-lived, session-bound authentication. For AI-assisted signal analysis, retain the raw recording and a human-checkable frequency or waveform view so that a model's answer can be independently tested.

## NPC closing words

> Well, I'll be bamboozled! Eight for eight, straight out of the static.
>
> A PIN whispered at a train station is a PIN told to the whole platform. Angel should change it. I'll... let her know. Eventually.
>
> The digits are safe with me. Safe-ish. Safe-adjacent.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Two of a Kind](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintDTMF2)** · *From Shifty McShuffles*

> Every keypad button sings two notes at once. Find the pairs, and a standard telephone table will tell you which button made them.


**[Too Quiet to Hear](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintDTMF1)** · *From Shifty McShuffles*

> Some evidence never shows up by ear, however loud you turn it. Audio tools can show you a recording, not just play it.
