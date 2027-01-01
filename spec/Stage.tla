---- MODULE Stage ----
EXTENDS Naturals
CONSTANTS WaitForLoad, Mask, Cancel, Cover
VARIABLES live, top, media, blank, covered, wrong, settled
v == <<live,top,media,blank,covered,wrong,settled>>
Items == {1,2}
\* Media is cold, previewed by its thumbnail, ready or failed. An item can load before it is chosen.
Init == live=1 /\ top=0 /\ media=[i \in Items |-> "cold"] /\ blank=FALSE /\ covered=FALSE /\ wrong=FALSE /\ settled=FALSE
Dark == blank \/ (Cover /\ covered)
Exposed == Dark /\ ~Dark' /\ top' \notin {0,live'} /\ media'[live']#"failed"
Command == /\ ~settled /\ live'=3-live /\ blank' \in BOOLEAN /\ covered'=(blank' \/ covered)
           /\ UNCHANGED <<top,media,settled>> /\ wrong'=(wrong \/ Exposed)
Freeze == ~settled /\ settled'=TRUE /\ blank'=FALSE /\ UNCHANGED <<live,top,media,covered>> /\ wrong'=(wrong \/ Exposed)
Load == /\ \E i \in Items :
           /\ \/ media[i]="cold" /\ media'=[media EXCEPT ![i]="preview"]
              \/ media[i] \in {"cold","preview"} /\ media'=[media EXCEPT ![i]="ready"]
              \/ media[i] \in {"cold","preview"} /\ media'=[media EXCEPT ![i]="failed"]
        /\ UNCHANGED <<live,top,blank,covered,wrong,settled>>
Finish == /\ media[live] \in {"cold","preview"} /\ media' \in {[media EXCEPT ![live]="ready"],[media EXCEPT ![live]="failed"]}
          /\ UNCHANGED <<live,top,blank,covered,wrong,settled>>
Drop == /\ \E i \in Items \ {live,top} : media[i]#"cold" /\ media'=[media EXCEPT ![i]="cold"]
        /\ UNCHANGED <<live,top,blank,covered,wrong,settled>>
Reveal == /\ \E i \in Items : (i=live \/ ~Cancel) /\ top#i /\ media[i] \in {"preview","ready"} /\ top'=i /\ wrong'=(wrong \/ i#live)
          /\ UNCHANGED <<live,media,blank,covered,settled>>
Uncover == /\ covered /\ ~blank /\ (top=live \/ media[live]="failed") /\ covered'=FALSE
           /\ UNCHANGED <<live,top,media,blank,settled>> /\ wrong'=(wrong \/ Exposed)
Next == Command \/ Freeze \/ Load \/ Finish \/ Drop \/ Reveal \/ Uncover \/ UNCHANGED v
Spec == Init /\ [][Next]_v /\ WF_v(Finish) /\ WF_v(Reveal) /\ WF_v(Uncover)
Showing == IF (Mask /\ blank) \/ top#live \/ (WaitForLoad /\ media[live]#"ready") THEN 0 ELSE live
Truth == (Showing#0 => (media[live]="ready" /\ ~blank /\ top=live)) /\ ~wrong
Progress == settled ~> (Showing=live \/ media[live]="failed")
Witness == ~(settled /\ Showing=live)
====
