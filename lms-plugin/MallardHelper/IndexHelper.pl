#!/usr/bin/perl
# THE LIBRARY INDEX'S HELPER PROGRAM (bug-list item 241). Lyrion runs on one thread, and its heavy work goes to programs
# of their own (its scanner, the transcoders). The plugin's index read every album row and its facts on that thread, a
# page at a time, after every scan: minutes of steps between everything else Lyrion does on a large library. This program
# does that reading instead, started by IndexJob.pm as Lyrion starts its scanner (Lyrion's own perl, $^X, on every
# platform): it opens Lyrion's library database READ-ONLY (WAL: a reader never holds up the scanner's writes), reads the
# rows as Lyrion's albums query makes them (AlbumRows.pm) and their facts (Facts.pm), makes the index's rows
# (Rows.pm), and writes them where IndexDisk.pm keeps them. Lyrion's thread only lays the owner's edits on and swaps the
# index in.
#   perl IndexHelper.pl <job file>
# The job file, written by IndexJob.pm, is lines of "<key>\t<value>": inc (each of Lyrion's @INC, so its bundled DBI,
# DBD::SQLite and JSON::XS load), db, persist, out, collate, icu, groupdiscs, ignoreReleaseTypes, disc, of, kbps, lyrion.
# It writes <out> (a temporary file, then renamed), <out>.progress as it goes, and <out>.err when it fails; exit 0 on success.

use strict;

my (%job, @inc);
BEGIN {
	my $file = $ARGV[0];
	if (defined $file && open(my $fh, '<', $file)) {
		binmode $fh;
		while (my $l = <$fh>) {
			$l =~ s/[\r\n]+$//;
			my ($k, $v) = split /\t/, $l, 2;
			next unless defined $v;
			if ($k eq 'inc') { push @inc, $v } else { $job{$k} = $v }
		}
		close $fh;
	}
	unshift @INC, @inc;
}

my $out = $job{out};
exit 2 unless $out;
my $ok = eval { run(); 1 };
unless ($ok) {
	my $err = $@ || 'unknown';
	unlink "$out.tmp";
	if (open(my $fh, '>', "$out.err")) { print $fh $err; close $fh }
	exit 1;
}
exit 0;

sub run {
	require DBI;
	require Plugins::MallardHelper::AlbumRows;
	require Plugins::MallardHelper::Facts;
	require Plugins::MallardHelper::Rows;
	require Plugins::MallardHelper::IndexDisk;
	eval { setpriority(0, 0, getpriority(0, 0) + 10) } unless $^O eq 'MSWin32';   # behind Lyrion, as its scanner can be
	utf8::decode($job{$_}) for grep { defined $job{$_} } qw(disc of kbps);
	die "no library database\n" unless $job{db} && -f $job{db};

	my $dbh = DBI->connect('dbi:SQLite:uri=' . uri($job{db}) . '?mode=ro', '', '', { RaiseError => 1, PrintError => 0, AutoCommit => 1 })
		or die "the library database didn't open\n";
	eval { $dbh->do('PRAGMA query_only = 1') };
	# the plays and the dates Lyrion keeps across rescans: its persistent database, attached under Lyrion's own name
	eval { $dbh->do("ATTACH '" . uri($job{persist}) . "?mode=ro' AS persistentdb") } if $job{persist} && -f $job{persist};

	# Lyrion's own collation (an ICU one loaded as Lyrion loads it), else the Unicode one it falls back to
	my $collate = $job{collate} // '';
	if ($collate =~ /COLLATE\s+([A-Za-z0-9_]+)/ && $1 ne 'perllocale' && $1 ne 'perl') {
		my $c = $1;
		$ENV{ICU_DATA} = $job{icu} if $job{icu};
		my @path = $^O eq 'MSWin32' && $job{icu} ? ($job{icu}) : ();
		eval { $dbh->do('SELECT icu_load_collation(' . join(',', ('?') x (2 + @path)) . ')', undef, $c, $c, @path); 1 }
			or $collate = 'COLLATE perllocale ';
	}
	my %opts = (collate => $collate, groupdiscs => $job{groupdiscs}, ignoreReleaseTypes => $job{ignoreReleaseTypes},
		disc => $job{disc}, of => $job{of});
	my $pretty = Plugins::MallardHelper::Facts::prettyLike(defined $job{kbps} ? $job{kbps} : 'kbps');

	my $total = Plugins::MallardHelper::AlbumRows::count($dbh);
	my $page = int($job{page} || 0) || 1000;
	my (@rows, %facts);
	my $start = 0;
	while ($start < $total) {
		my $loop = Plugins::MallardHelper::AlbumRows::page($dbh, $start, $page, \%opts);
		last unless @$loop;
		# facts that can't be read leave the rows without them, as the build on Lyrion's thread does
		my $f = eval { Plugins::MallardHelper::Facts::of($dbh, [ map { $_->{id} } @$loop ], $pretty) } || {};
		@facts{ keys %$f } = values %$f;
		push @rows, Plugins::MallardHelper::Rows::albumRecord($loop->[$_], $start + $_) for 0 .. $#$loop;
		$start += @$loop;
		if (open(my $fh, '>', "$out.progress")) { print $fh ($start < $total ? $start / $total : 1); close $fh }
	}
	$dbh->disconnect;

	my $bytes = Plugins::MallardHelper::IndexDisk::encode(\@rows, \%facts, defined $job{lyrion} ? $job{lyrion} : '');
	die "the rows couldn't be written as JSON\n" unless defined $bytes;
	open(my $fh, '>', "$out.tmp") or die "can't write $out.tmp: $!\n";
	binmode $fh;
	print $fh $bytes;
	close $fh or die "can't write $out.tmp: $!\n";
	rename "$out.tmp", $out or die "can't rename to $out: $!\n";
}

# A path as an SQLite file: URI (forward slashes; % ? # escaped; a Windows drive as file:///C:/…).
sub uri {
	my $p = shift;
	$p =~ s{\\}{/}g;
	$p =~ s/([%?#])/sprintf('%%%02X', ord $1)/ge;
	return $p =~ m{^[A-Za-z]:/} ? "file:///$p" : "file:$p";
}
