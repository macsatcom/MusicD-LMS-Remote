package Plugins::MallardHelper::ApiRadio;

# RANDOM ALBUM RADIO AND THE "PLAY SOMETHING" BUTTONS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/radio?zone=              { enabled, zones, dstm }   POST { zone, enabled } (then a look at once)
#        dstm: Lyrion's Don't Stop The Music is enabled — the apps hide this radio's switch, and it doesn't run
#   POST /mallard/api/play-unheard { zone }    an album not played in 6 months (else any), played now
#   GET  /mallard/api/shortcut/play-random?zone=<name>   GET …/play-unheard?zone=<name>   (players by NAME: Shortcuts)
# The radio's players are the store's "radio-zones": a change refused while a server mirrors the store.

use strict;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Radio;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Views;

sub routes { ('radio' => \&_get, 'shortcut/play-random' => sub { _shortcut(@_, 0) }, 'shortcut/play-unheard' => sub { _shortcut(@_, 1) }) }
sub posts { ('radio' => \&_set, 'play-unheard' => \&_unheard) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _plays { my ($p) = Plugins::MallardHelper::Store::doc('plays'); ref $p eq 'ARRAY' ? $p : [] }

sub _get {
	my ($q, $done) = @_;
	my $id = _q($q->{zone});
	$done->(200, { enabled => (defined $id && length $id && Plugins::MallardHelper::Radio::isOn($id) ? \1 : \0), zones => Plugins::MallardHelper::Radio::zones(),
		dstm => (Plugins::MallardHelper::Radio::dstmPresent() ? \1 : \0) });
}

sub _set {
	my ($q, $done) = @_;
	my $id = $q->{zone};
	my $on = $q->{enabled} ? 1 : 0;
	return $done->(400, { error => 'zone required' }) unless defined $id && !ref $id && length $id;
	return $done->(409, { error => "Lyrion's Don't Stop The Music picks the albums here", dstm => \1 }) if $on && Plugins::MallardHelper::Radio::dstmPresent();
	if (Plugins::MallardHelper::Store::mirrored()) { return $done->(409, { error => 'The Mallard server runs the radio while it runs: switch it there', server => \1 }) }
	my ($d, $rev) = Plugins::MallardHelper::Store::doc('radio-zones');
	my @zones = grep { $_ ne "$id" } @{ Plugins::MallardHelper::Radio::zones() };
	push @zones, "$id" if $on;
	defined Plugins::MallardHelper::Store::put('radio-zones', { zones => \@zones }, $rev) or return $done->(409, { error => 'Changed at the same moment: try again' });
	$done->(200, { ok => \1, enabled => ($on ? \1 : \0) });
	eval { Plugins::MallardHelper::Radio::runFor("$id", 1) } if $on;   # the owner just asked for music: a silent player starts now
}

# An album not played in 6 months, else any (one per album).
sub _unheardPick {
	my $ix = shift;
	my $heard = Plugins::MallardHelper::Views::playedTitlesSince(_plays(), time() * 1000 - 6 * 30 * 24 * 60 * 60 * 1000);
	my $pool = Plugins::MallardHelper::Browse::unplayedPool($ix, $heard);
	$pool = $ix->{shown} || $ix->{records} unless @$pool;
	return $pool->[ int(rand(@$pool)) ];
}

sub _unheard {
	my ($q, $done) = @_;
	my $id = $q->{zone};
	return $done->(400, { error => 'zone required' }) unless $id;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		return $done->(503, { error => 'No albums available' }) unless @{ $ix->{records} };
		my $client = Slim::Player::Client::getClient($id) or return $done->(404, { error => 'No such player' });
		my $rec = _unheardPick($ix);
		Slim::Control::Request::executeRequest($client, ['playlistcontrol', 'cmd:load', "album_id:$rec->{id}"]);   # its own id, as the server plays it
		$done->(200, { ok => \1, album => { title => $rec->{title}, subtitle => $rec->{subtitle} } });
	});
}

sub _shortcut {
	my ($q, $done, $unheard) = @_;
	my $want = lc(_q($q->{zone}) // ''); $want =~ s/^\s+|\s+$//g;
	my $players = Plugins::MallardHelper::ApiZones::players();
	my ($p) = length $want ? grep { my $n = lc($_->{name} // ''); $n =~ s/^\s+|\s+$//g; $n eq $want } @$players : ();
	return $done->(404, { error => 'Unknown zone', zones => [ map { $_->{name} } @$players ] }) unless $p;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		return $done->(503, { error => 'No albums available' }) unless @{ $ix->{records} };
		my $pool = $ix->{shown} || $ix->{records};
		my $rec = $unheard ? _unheardPick($ix) : $pool->[ int(rand(@$pool)) ];
		my $client = Slim::Player::Client::getClient($p->{id}) or return $done->(404, { error => 'No such player' });
		Plugins::MallardHelper::Album::playRecord($client, $rec, 'now');
		$done->(200, { ok => \1, zone => $p->{name}, album => { title => $rec->{title}, subtitle => $rec->{subtitle} } });
	});
}

1;
