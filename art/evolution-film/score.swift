// Original four-bar evolution cues. Usage: swift score.swift 0|1|2 output.caf
// Offline sampler session using the General MIDI bank supplied by macOS.
import AVFoundation
import Foundation

let stage = Int(CommandLine.arguments[1])!, sr = 44100.0, beat = 0.5
precondition((0...2).contains(stage))
let engine = AVAudioEngine(), format = AVAudioFormat(standardFormatWithSampleRate: sr, channels: 2)!
let bank = URL(fileURLWithPath: "/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls")
let bus = AVAudioMixerNode(), room = AVAudioUnitReverb()
engine.attach(bus); engine.attach(room)
room.loadFactoryPreset(.mediumHall2); room.wetDryMix = 13
engine.connect(bus, to: room, format: format); engine.connect(room, to: engine.mainMixerNode, format: format)
var players = [AVAudioUnitSampler]()
// Lead, strings, harp, bass, timpani, kit, glockenspiel, horns, choir.
let programs = [[73,48,46,43,47,0,9,60,52],[60,48,46,33,47,0,9,61,52],[56,48,46,43,47,0,9,60,52]][stage]
let gains: [Float] = [-9,-13,-11,-12,-10,-16,-17,-14,-19]
let pans: [Float] = [0,-0.33,0.48,0,-0.18,0.16,0.62,-0.43,0.27]
for (i,p) in programs.enumerated() {
    let s = AVAudioUnitSampler(); engine.attach(s); engine.connect(s,to:bus,format:format)
    try s.loadSoundBankInstrument(at:bank,program:UInt8(p),bankMSB:i==5 ? UInt8(kAUSampler_DefaultPercussionBankMSB) : UInt8(kAUSampler_DefaultMelodicBankMSB),bankLSB:0)
    s.masterGain=gains[i]; s.stereoPan=pans[i]; players.append(s)
}
struct Event { let sample:Int, track:Int, pitch:UInt8, velocity:UInt8 }
var events=[Event]()
func note(_ tr:Int,_ at:Double,_ key:Int,_ beats:Double,_ velocity:Int){
    let start=Int((at*beat*sr).rounded()), end=Int(((at+beats)*beat*sr).rounded())
    events.append(Event(sample:start,track:tr,pitch:UInt8(key),velocity:UInt8(velocity)))
    events.append(Event(sample:end,track:tr,pitch:UInt8(key),velocity:0))
}
// D–A–D, then a rising answer; the same call is first a flute, then horn, then trumpet.
let major=stage==0, third=major ? 66:65
let melody:[(Double,Int,Double,Int)]=[(0.25,62,0.62,86),(1,69,0.41,88),(1.5,74,1.25,98),(3,72,0.42,78),(3.5,69,0.45,80),(4,third+12,1.22,93),(5.5,76,0.42,86),(6,74,0.86,90),(7,69,0.70,82),(8,67,0.70,86),(8.75,69,0.20,78),(9,72,0.70,90),(10,73,0.67,92),(10.75,76,0.44,97),(12,78,1.20,108),(13.5,76,0.42,84),(14,74,1.33,98)]
for (t,k,l,v) in melody {note(0,t,k,l,v);if t==0.25 || t==1.5 || t==12 || t==14 {note(6,t+0.025,k+12,0.6,80)}}
let chords = [[50,57,third,69],[46,53,62,65],[43,55,62,67],[45,52,61,67],[50,57,66,74]]
for (c,start,length) in [(0,0,4),(1,4,4),(2,8,2),(3,10,2),(4,12,4)] {
    let ch=chords[c], at=Double(start)
    // Leave an actual breath before the reveal downbeat.
    let hold=Double(length)-(c==3 ? 0.65 : c==4 ? 0.62 : 0.12)
    for (j,k) in ch.dropFirst().enumerated(){
        note(1,at+0.012*Double(j),k,hold,stage==0 ? 66 : 80)
        if stage==2 && c>=2 {note(8,at,k,hold,78)}
        if c==4 || (stage>0 && c==1) {note(7,at+0.02,k,hold,stage==2 ? 93 : 75)}
    }
    for n in 0..<(2*length) where !(c==3 && n>=3) && !(c==4 && n>=4){
        let tones=[ch[1],ch[2],ch[3],ch[2]]
        note(2,at+Double(n)*0.5,tones[n%4]+(stage==0 ? 12:0),0.39,65+(n%4==0 ? 12:0))
    }
    note(3,at,ch[0]-12,c==4 ? 3.3 : 1.28,94)
    if length==4 && c != 4 {note(3,at+2,ch[0]-5,0.70,78);note(3,at+3,ch[0]-12,0.66,82)}
}
for b in [0,4,8,12]{note(4,Double(b),b==8 ? 43:38,b==12 ? 1.6:0.82,stage==0 ? 75:102)}
if stage>0 {
    for b in [0.0,2.5,4,6,8,9.5,12]{note(5,b,36,0.25,105)}
    for b in [1.0,3,5,7,9]{note(5,b+0.012,38,0.2,85)}
    for n in 0..<21 {note(5,Double(n)*0.5,42,0.12,n%2==0 ? 65:52)}
}
for (j,k) in [43,45,47,50].enumerated(){note(4,10.25+Double(j)*0.31,k,0.21,67+7*j)}
note(5,12,49,1.7,stage==2 ? 101:76)
events.sort{$0.sample==$1.sample ? $0.velocity<$1.velocity : $0.sample<$1.sample}
let file=try AVAudioFile(forWriting:URL(fileURLWithPath:CommandLine.arguments[2]),settings:format.settings)
try engine.enableManualRenderingMode(.offline,format:format,maximumFrameCount:512)
try engine.start();defer{engine.stop()}
let buffer=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:512)!
let frames=Int(8*sr);var cursor=0,index=0
while cursor<frames {
    while index<events.count && events[index].sample<=cursor {
        let e=events[index],s=players[e.track];if e.velocity==0 {s.stopNote(e.pitch,onChannel:0)} else {s.startNote(e.pitch,withVelocity:e.velocity,onChannel:0)};index+=1
    }
    let next=index<events.count ? events[index].sample:frames,n=min(512,min(next-cursor,frames-cursor))
    let status=try engine.renderOffline(AVAudioFrameCount(n),to:buffer)
    if status == .cannotDoInCurrentContext {continue}
    guard status == .success,buffer.frameLength>0 else {fatalError("Offline audio render failed: \(status.rawValue)")}
    try file.write(from:buffer);cursor+=Int(buffer.frameLength)
}
if #available(macOS 15.0, *) { file.close() }
